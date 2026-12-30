require "rails_helper"
require "tempfile"

RSpec.describe "Secure Project and Task Attachments", type: :request do
  let(:valid_png) { "\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01".b }
  let(:valid_pdf) { "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n".b }
  let(:fake_pdf)  { "<html><script>alert(1)</script></html>".b }

  let!(:emp_owner) do
    Employee.create!(name: "Sharadhi VK", email: "owner@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:owner_user) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_member) do
    Employee.create!(name: "Aditya Karun", email: "aditya@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:member_user) do
    User.create!(email: emp_member.email, name: emp_member.name, password: "Welcome@2026", role: "member", employee: emp_member)
  end
  let!(:emp_outsider) do
    Employee.create!(name: "Outsider", email: "outsider@avancerpi.local", role: "Engineer", vertical: "automation")
  end
  let!(:outsider_user) do
    User.create!(email: emp_outsider.email, name: emp_outsider.name, password: "Welcome@2026", role: "member", employee: emp_outsider)
  end
  let!(:project) do
    Project.create!(name: "Docs Hub", vertical: "product", visibility: "private", owner: emp_owner)
  end
  let!(:task) do
    Task.create!(project: project, assignee: emp_member, title: "Upload wireframe")
  end

  before do
    ProjectMember.create!(project: project, employee: emp_member, allocation_percent: 50)
    @tmp_storage = Dir.mktmpdir("pm-rails-storage-test")
    allow(StorageService).to receive(:root_dir).and_return(File.expand_path(@tmp_storage))
  end

  after do
    FileUtils.rm_rf(@tmp_storage) if @tmp_storage
  end

  def uploaded(bytes, filename, content_type)
    file = Tempfile.new(["upload", File.extname(filename)])
    file.binmode
    file.write(bytes)
    file.rewind
    Rack::Test::UploadedFile.new(file.path, content_type, true, original_filename: filename)
  end

  def auth_only(user)
    { "Authorization" => "Bearer #{JwtService.encode(user)}" }
  end

  it "validates magic bytes (rejects spoofed PDF/PNG), allows valid image & PDF upload, authorized download, isolation, and delete" do
    # 1. Spoofed file (HTML disguised as .pdf with application/pdf header) -> REJECTED 422!
    post "/api/v1/projects/#{project.id}/attachments",
         params: { file: uploaded(fake_pdf, "evil.pdf", "application/pdf") },
         headers: auth_only(owner_user)
    expect(response).to have_http_status(:unprocessable_content)
    expect(json_response.dig("error", "code")).to eq("VALIDATION_ERROR")

    # 2. Valid PNG uploaded to project
    post "/api/v1/projects/#{project.id}/attachments",
         params: { file: uploaded(valid_png, "diagram.png", "image/png") },
         headers: auth_only(member_user)
    expect(response).to have_http_status(:created)
    png_id = json_response["id"]
    expect(json_response["content_type"]).to eq("image/png")
    expect(json_response["is_image"]).to eq(true)
    expect(json_response["uploader_name"]).to eq("Aditya Karun")

    # 3. Valid PDF uploaded to task (even if browser lied and sent text/plain)
    post "/api/v1/tasks/#{task.id}/attachments",
         params: { file: uploaded(valid_pdf, "spec.pdf", "text/plain") },
         headers: auth_only(owner_user)
    expect(response).to have_http_status(:created)
    pdf_id = json_response["id"]
    expect(json_response["content_type"]).to eq("application/pdf")

    # 4. Authorized download returns exact bytes + nosniff header
    get "/api/v1/attachments/#{png_id}/download", headers: auth_only(owner_user)
    expect(response).to have_http_status(:ok)
    expect(response.headers["X-Content-Type-Options"]).to eq("nosniff")
    expect(response.body.b).to eq(valid_png)

    # 5. Outsider on private project gets 404 (no leak!)
    get "/api/v1/attachments/#{png_id}/download", headers: auth_only(outsider_user)
    expect(response).to have_http_status(:not_found)

    # 6. Member cannot delete owner's attachment (403); owner can delete any (204)
    delete "/api/v1/attachments/#{pdf_id}", headers: auth_only(member_user)
    expect(response).to have_http_status(:forbidden)

    delete "/api/v1/attachments/#{png_id}", headers: auth_only(member_user)
    expect(response).to have_http_status(:no_content)

    # 7. Archived project blocks upload (409)
    post "/api/v1/projects/#{project.id}/archive", headers: auth_headers_for(owner_user)
    post "/api/v1/projects/#{project.id}/attachments",
         params: { file: uploaded(valid_pdf, "blocked.pdf", "application/pdf") },
         headers: auth_only(owner_user)
    expect(response).to have_http_status(:conflict)
  end

  it "deletes the stored blob if Attachment.create! fails so no orphaned file remains on disk" do
    allow(Attachment).to receive(:create!).and_raise(ActiveRecord::StatementInvalid, "simulated db failure")

    expect do
      AttachmentService.upload_to_project!(
        project_id: project.id,
        uploaded_file: uploaded(valid_png, "orphan-check.png", "image/png"),
        user: owner_user
      )
    end.to raise_error(ActiveRecord::StatementInvalid, /simulated db failure/)

    remaining_files = Dir.glob(File.join(@tmp_storage, "**", "*")).select { |path| File.file?(path) }
    expect(remaining_files).to be_empty
  end
end
