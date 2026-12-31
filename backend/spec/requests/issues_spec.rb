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

    # Verify status-change & promotion notifications were delivered to member
    get "/api/v1/notifications", headers: auth_headers_for(member_user)
    member_events = json_response["notifications"].map { |n| n["event_type"] }
    expect(member_events).to include("comment_mention", "issue_status_changed", "issue_promoted")

    # 8. Unmentioned comment still notifies the other project participant
    post "/api/v1/issues/#{issue_id}/comments",
         params: { body: "Following up on staging logs." }.to_json,
         headers: auth_headers_for(member_user)
    expect(response).to have_http_status(:created)

    get "/api/v1/notifications", headers: auth_headers_for(owner_user)
    expect(json_response["notifications"].map { |n| n["event_type"] }).to include("issue_comment")
  end

  it "binds issues strictly to project members, blocks outsiders on public projects, and prevents private @mention leaks" do
    # 1. Outsider cannot raise an issue on a public project they do not belong to (403)
    post "/api/v1/projects/#{other_project.id}/issues",
         params: { title: "Should be blocked" }.to_json,
         headers: auth_headers_for(outsider_user)
    expect(response).to have_http_status(:forbidden)

    # 2. Cannot assign an issue to someone outside the project's active team (422)
    post "/api/v1/projects/#{project.id}/issues",
         params: { title: "Outside assignee", assignee_id: emp_outsider.id }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:unprocessable_content)
    expect(json_response.dig("error", "code")).to eq("VALIDATION_ERROR")

    # 3. Outsider can view a public project issue read-only (can_edit/comment/reopen/promote all false)
    post "/api/v1/projects/#{other_project.id}/issues",
         params: { title: "Public project issue", assignee_id: emp_owner.id }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)
    pub_issue_id = json_response["id"]

    get "/api/v1/issues/#{pub_issue_id}", headers: auth_headers_for(outsider_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["can_edit"]).to eq(false)
    expect(json_response["can_comment"]).to eq(false)
    expect(json_response["can_promote"]).to eq(false)
    expect(json_response["can_delete"]).to eq(false)

    post "/api/v1/issues/#{pub_issue_id}/comments",
         params: { body: "Trying to hijack" }.to_json,
         headers: auth_headers_for(outsider_user)
    expect(response).to have_http_status(:forbidden)

    # 4. Private project @mention of outsider sends ZERO notifications
    post "/api/v1/projects/#{project.id}/issues",
         params: { title: "Secret bug", assignee_id: emp_member.id }.to_json,
         headers: auth_headers_for(owner_user)
    priv_issue_id = json_response["id"]

    post "/api/v1/issues/#{priv_issue_id}/comments",
         params: { body: "Paging @outsider on private issue" }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)

    get "/api/v1/notifications", headers: auth_headers_for(outsider_user)
    expect(json_response["notifications"]).to be_empty

    # 5. Released alumni cannot raise a new issue on the project (403)
    ProjectMember.where(project: project, employee: emp_member).update_all(released_at: Time.current, release_reason: "project_completed")
    post "/api/v1/projects/#{project.id}/issues",
         params: { title: "After release" }.to_json,
         headers: auth_headers_for(member_user)
    expect(response).to have_http_status(:forbidden)
  end
end
