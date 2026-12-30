require "rails_helper"

RSpec.describe "4-Column Kanban Board and Persisted Ordering", type: :request do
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
  let!(:emp_other) do
    Employee.create!(name: "Arya Joshi", email: "arya@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:other_user) do
    User.create!(email: emp_other.email, name: emp_other.name, password: "Welcome@2026", role: "member", employee: emp_other)
  end
  let!(:project) do
    Project.create!(name: "Kanban Alpha", vertical: "product", owner: emp_owner)
  end

  before do
    ProjectMember.create!(project: project, employee: emp_worker, allocation_percent: 50)
  end

  it "moves tasks across 4 columns including review, persists board_position, and enforces RBAC" do
    post "/api/v1/tasks",
         params: { project_id: project.id, title: "Card 1", assignee_id: emp_worker.id, priority: "high" }.to_json,
         headers: auth_headers_for(owner_user)
    c1 = json_response["id"]

    post "/api/v1/tasks",
         params: { project_id: project.id, title: "Card 2", assignee_id: emp_worker.id, priority: "medium" }.to_json,
         headers: auth_headers_for(owner_user)
    c2 = json_response["id"]

    post "/api/v1/tasks",
         params: { project_id: project.id, title: "Card 3", assignee_id: emp_worker.id, priority: "low" }.to_json,
         headers: auth_headers_for(owner_user)
    c3 = json_response["id"]

    # Reorder Card 3 to top (position 0) in todo
    patch "/api/v1/tasks/#{c3}/move",
          params: { status: "todo", board_position: 0 }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["board_position"]).to eq(0)

    get "/api/v1/projects/#{project.id}", headers: auth_headers_for(owner_user)
    expect(json_response["tasks"].map { |t| t["id"] }).to eq([c3, c1, c2])

    # Unauthorized member CANNOT move someone else's task
    patch "/api/v1/tasks/#{c1}/move",
          params: { status: "review", board_position: 0 }.to_json,
          headers: auth_headers_for(other_user)
    expect(response).to have_http_status(:forbidden)

    # Assigned worker moves Card 1 to review -> project auto-promotes to in_progress
    patch "/api/v1/tasks/#{c1}/move",
          params: { status: "review", board_position: 0 }.to_json,
          headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["status"]).to eq("review")
    expect(json_response.dig("project_lifecycle", "delivery_status")).to eq("in_progress")

    # Project counts include review
    get "/api/v1/projects/#{project.id}", headers: auth_headers_for(owner_user)
    expect(json_response.dig("counts", "review")).to eq(1)
    expect(json_response.dig("counts", "todo")).to eq(2)

    # Archived project blocks moves with 409
    post "/api/v1/projects/#{project.id}/archive", headers: auth_headers_for(owner_user)
    patch "/api/v1/tasks/#{c1}/move",
          params: { status: "completed", board_position: 0 }.to_json,
          headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:conflict)
  end
end
