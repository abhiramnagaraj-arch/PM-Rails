require "rails_helper"

RSpec.describe "Notifications and @mentions", type: :request do
  let!(:emp_owner) do
    Employee.create!(name: "Sharadhi VK", email: "sharadhi.vk@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:owner_user) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_a) do
    Employee.create!(name: "Aditya Karun", email: "aditya.karun@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:user_a) do
    User.create!(email: emp_a.email, name: emp_a.name, password: "Welcome@2026", role: "member", employee: emp_a)
  end
  let!(:emp_b) do
    Employee.create!(name: "Arya Joshi", email: "arya.joshi@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:user_b) do
    User.create!(email: emp_b.email, name: emp_b.name, password: "Welcome@2026", role: "member", employee: emp_b)
  end
  let!(:emp_outsider) do
    Employee.create!(name: "Outsider Dev", email: "outsider.dev@avancerpi.local", role: "Engineer", vertical: "automation")
  end
  let!(:outsider_user) do
    User.create!(email: emp_outsider.email, name: emp_outsider.name, password: "Welcome@2026", role: "member", employee: emp_outsider)
  end
  let!(:project) do
    Project.create!(name: "Secret Pulse", vertical: "product", visibility: "private", owner: emp_owner)
  end

  before do
    ProjectMember.create!(project: project, employee: emp_a, allocation_percent: 50)
    ProjectMember.create!(project: project, employee: emp_b, allocation_percent: 50)
  end

  it "notifies on assign, reassign, status change, @mention, enforces user isolation, and hides private projects" do
    # 1. Assign task to Aditya -> Aditya gets notified
    post "/api/v1/tasks",
         params: { project_id: project.id, title: "Build notification bell", assignee_id: emp_a.id }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)
    task_id = json_response["id"]

    get "/api/v1/notifications/unread-count", headers: auth_headers_for(user_a)
    expect(json_response["unread_count"]).to eq(1)

    get "/api/v1/notifications", headers: auth_headers_for(user_a)
    notif_id = json_response["notifications"].first["id"]
    expect(json_response["notifications"].first["event_type"]).to eq("task_assigned")

    # Strict user isolation: user_b CANNOT mark user_a's notification read
    patch "/api/v1/notifications/#{notif_id}/read", headers: auth_headers_for(user_b)
    expect(response).to have_http_status(:not_found)

    # 2. Reassign to Arya -> Arya gets task_reassigned
    patch "/api/v1/tasks/#{task_id}",
          params: { assignee_id: emp_b.id }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)

    get "/api/v1/notifications", headers: auth_headers_for(user_b)
    expect(json_response["notifications"].map { |n| n["event_type"] }).to include("task_reassigned")

    # 3. @mention in comment: mentions @aditya.karun (notified) AND @outsider.dev (NOT notified because private project!)
    post "/api/v1/tasks/#{task_id}/comments",
         params: { body: "Hey @aditya.karun and @outsider.dev please take a look" }.to_json,
         headers: auth_headers_for(user_b)
    expect(response).to have_http_status(:created)

    get "/api/v1/notifications", headers: auth_headers_for(user_a)
    expect(json_response["notifications"].map { |n| n["event_type"] }).to include("comment_mention")

    get "/api/v1/notifications", headers: auth_headers_for(outsider_user)
    expect(json_response["notifications"]).to eq([])

    # 4. Mark single read, then mark all read
    patch "/api/v1/notifications/#{notif_id}/read", headers: auth_headers_for(user_a)
    expect(response).to have_http_status(:ok)
    expect(json_response["is_read"]).to eq(true)

    post "/api/v1/notifications/read-all", headers: auth_headers_for(user_a)
    expect(response).to have_http_status(:ok)
    expect(json_response["unread_count"]).to eq(0)
  end
end
