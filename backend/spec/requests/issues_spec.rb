require "rails_helper"

RSpec.describe "Issue Management", type: :request do
  let!(:emp_owner) do
    Employee.create!(name: "Sharadhi VK", email: "sharadhi@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:owner_user) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_member) do
    Employee.create!(name: "Aditya Karun", email: "aditya.karun@avancerpi.local", role: "Engineer", vertical: "product")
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
    Project.create!(name: "Core Platform", vertical: "product", visibility: "private", owner: emp_owner)
  end
  let!(:other_project) do
    Project.create!(name: "Other Project", vertical: "automation", visibility: "public", owner: emp_owner)
  end
  let!(:linked_task) do
    Task.create!(project: project, assignee: emp_member, title: "Auth API", status: "in_progress", priority: "high")
  end
  let!(:other_task) do
    Task.create!(project: other_project, title: "Unrelated task")
  end

  before do
    ProjectMember.create!(project: project, employee: emp_member, allocation_percent: 50)
  end

  it "creates, validates cross-project task links, notifies, comments w/ @mentions, resolves, reopens, and promotes to escalation task" do
    # 1. Cross-project task link rejected with 422
    post "/api/v1/projects/#{project.id}/issues",
         params: { title: "Bad link", task_id: other_task.id }.to_json,
         headers: auth_headers_for(member_user)
    expect(response).to have_http_status(:unprocessable_content)

    # 2. Authorized member raises issue linked to task -> notifies owner
    post "/api/v1/projects/#{project.id}/issues",
         params: {
           title: "Token refresh race condition",
           description: "Happens under concurrent tabs",
           task_id: linked_task.id,
           assignee_id: emp_owner.id,
           severity: "critical"
         }.to_json,
         headers: auth_headers_for(member_user)
    expect(response).to have_http_status(:created)
    issue_id = json_response["id"]
    expect(json_response["severity"]).to eq("critical")
    expect(json_response["task_id"]).to eq(linked_task.id)
    expect(json_response["reporter_name"]).to eq("Aditya Karun")

    get "/api/v1/notifications", headers: auth_headers_for(owner_user)
    expect(json_response["notifications"].map { |n| n["event_type"] }).to include("issue_created")

    # 3. Private project isolation: outsider gets 404
    get "/api/v1/issues/#{issue_id}", headers: auth_headers_for(outsider_user)
    expect(response).to have_http_status(:not_found)

    # 4. Comment with @mention
    post "/api/v1/issues/#{issue_id}/comments",
         params: { body: "Looking into it @aditya.karun" }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)

    get "/api/v1/notifications", headers: auth_headers_for(member_user)
    expect(json_response["notifications"].map { |n| n["event_type"] }).to include("comment_mention")

    # 5. Resolve, then reopen
    patch "/api/v1/issues/#{issue_id}",
          params: { status: "resolved" }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["resolved_at"]).to be_present

    post "/api/v1/issues/#{issue_id}/reopen",
         params: { reason: "Reproduced in staging" }.to_json,
         headers: auth_headers_for(member_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["status"]).to eq("open")
    expect(json_response["reopen_count"]).to eq(1)
    expect(json_response["resolved_at"]).to be_nil

    # 6. History includes created, comment, status, reopened
    get "/api/v1/issues/#{issue_id}/history", headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    events = json_response.map { |a| a["event_type"] }
    expect(events).to include("issue_created", "issue_comment", "issue_status", "issue_reopened")

    # 7. Promote issue to escalation task
    post "/api/v1/issues/#{issue_id}/promote-to-task", headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)
    expect(json_response.dig("task", "task_type")).to eq("escalation")
    expect(json_response.dig("task", "priority")).to eq("high")
  end
end
