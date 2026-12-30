require "rails_helper"

RSpec.describe "Project Archive and Restore", type: :request do
  let!(:emp_owner) do
    Employee.create!(name: "Sharadhi VK", email: "owner@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:owner_user) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_worker) do
    Employee.create!(name: "Aditya Karun", email: "aditya@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:worker_user) do
    User.create!(email: emp_worker.email, name: emp_worker.name, password: "Welcome@2026", role: "member", employee: emp_worker)
  end
  let!(:project) do
    Project.create!(name: "Legacy Portal", vertical: "product", owner: emp_owner, delivery_status: "in_progress")
  end
  let!(:task) do
    Task.create!(project: project, assignee: emp_worker, title: "Migrate footer", status: "in_progress", priority: "medium")
  end

  before do
    ProjectMember.create!(project: project, employee: emp_worker, allocation_percent: 50)
  end

  it "forbids non-owner from archiving, archives with audit trail, hides from active list, freezes tasks, and restores cleanly" do
    # Non-owner forbidden
    post "/api/v1/projects/#{project.id}/archive",
         params: { reason: "Done" }.to_json,
         headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:forbidden)

    # Owner archives project with reason
    post "/api/v1/projects/#{project.id}/archive",
         params: { reason: "Sunsetted after v2 launch" }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["is_archived"]).to eq(true)
    expect(json_response["archived_by_name"]).to eq("Sharadhi VK")
    expect(json_response["archived_at"]).to be_present
    expect(json_response["archive_reason"]).to eq("Sunsetted after v2 launch")
    expect(json_response["delivery_status"]).to eq("in_progress")

    # Hidden from default active list, visible in ?archived=true
    get "/api/v1/projects", headers: auth_headers_for(owner_user)
    expect(json_response.map { |p| p["id"] }).not_to include(project.id)

    get "/api/v1/projects?archived=true", headers: auth_headers_for(owner_user)
    expect(json_response.map { |p| p["id"] }).to include(project.id)

    # Existing project & task remain readable for audit
    get "/api/v1/projects/#{project.id}", headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["tasks"].length).to eq(1)

    # New task creation blocked with 409
    post "/api/v1/tasks",
         params: { project_id: project.id, title: "Should fail" }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:conflict)
    expect(json_response.dig("error", "code")).to eq("CONFLICT")

    # Editing/moving/deleting existing task blocked with 409 (frozen!)
    patch "/api/v1/tasks/#{task.id}",
          params: { status: "completed" }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:conflict)

    delete "/api/v1/tasks/#{task.id}", headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:conflict)

    # Allocation changes blocked with 409
    post "/api/v1/projects/#{project.id}/members",
         params: { employee_id: emp_worker.id, allocation_percent: 50 }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:conflict)

    # Restore preserves delivery_status and unfreezes tasks
    post "/api/v1/projects/#{project.id}/restore", headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["is_archived"]).to eq(false)
    expect(json_response["archived_at"]).to be_nil
    expect(json_response["archived_by_name"]).to be_nil
    expect(json_response["delivery_status"]).to eq("in_progress")

    # Can edit task again after restore
    patch "/api/v1/tasks/#{task.id}",
          params: { status: "completed" }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response.dig("project_lifecycle", "transition")).to eq("completed")
  end
end
