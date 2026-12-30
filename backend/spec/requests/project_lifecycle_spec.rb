require "rails_helper"

RSpec.describe "Project Delivery Lifecycle, Auto-Release, Owner Reopen, and Load Reset", type: :request do
  let!(:super_admin) do
    User.create!(email: "super@avancerpi.local", name: "System Admin", password: "Admin@2026", role: "super_admin")
  end
  let!(:emp_owner) do
    Employee.create!(name: "Sharadhi VK", email: "owner@avancerpi.local", role: "Project Manager", vertical: "leadership", capacity_limit: 8)
  end
  let!(:owner_user) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_worker) do
    Employee.create!(name: "Girish Kumar", email: "girish@avancerpi.local", role: "Infra Lead", vertical: "infrastructure", capacity_limit: 6)
  end
  let!(:worker_user) do
    User.create!(email: emp_worker.email, name: emp_worker.name, password: "Welcome@2026", role: "member", employee: emp_worker)
  end

  it "progresses initiated -> in_progress -> completed, releases crew, resets load points, and allows owner reopen" do
    # 1. Create project -> starts as initiated
    post "/api/v1/projects",
         params: { name: "Lifecycle Alpha", vertical: "infrastructure", owner_id: emp_owner.id, member_ids: [emp_worker.id] }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)
    project_id = json_response["id"]
    expect(json_response["delivery_status"]).to eq("initiated")

    # 2. Add two tasks (high=3, medium=2 => 5 active load points for worker)
    post "/api/v1/tasks",
         params: { project_id: project_id, title: "Task A", assignee_id: emp_worker.id, priority: "high" }.to_json,
         headers: auth_headers_for(owner_user)
    t1_id = json_response["id"]

    post "/api/v1/tasks",
         params: { project_id: project_id, title: "Task B", assignee_id: emp_worker.id, priority: "medium" }.to_json,
         headers: auth_headers_for(owner_user)
    t2_id = json_response["id"]

    # 3. Move Task A to in_progress -> project auto-promotes to in_progress
    patch "/api/v1/tasks/#{t1_id}",
          params: { status: "in_progress" }.to_json,
          headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:ok)
    expect(json_response.dig("project_lifecycle", "delivery_status")).to eq("in_progress")

    # 4. Complete Task A -> frees 3 load points immediately (5 -> 2)
    patch "/api/v1/tasks/#{t1_id}",
          params: { status: "completed" }.to_json,
          headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["completed_load_points"]).to eq(3)
    expect(json_response.dig("load_delta", "released_points")).to eq(3)
    expect(json_response.dig("load_delta", "after_points")).to eq(2)
    expect(json_response.dig("project_lifecycle", "delivery_status")).to eq("in_progress")

    # 5. Complete Task B -> ALL tasks completed => auto-completes project & releases worker!
    patch "/api/v1/tasks/#{t2_id}",
          params: { status: "completed" }.to_json,
          headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:ok)
    expect(json_response.dig("load_delta", "released_points")).to eq(2)
    expect(json_response.dig("load_delta", "after_points")).to eq(0)
    expect(json_response.dig("project_lifecycle", "transition")).to eq("completed")
    expect(json_response.dig("project_lifecycle", "released_count")).to eq(1)
    expect(json_response.dig("project_lifecycle", "freed_percent")).to eq(50)

    # Confirm active allocation dropped to 0% while alumni preserved on Project Detail
    get "/api/v1/employees/#{emp_worker.id}/profile", headers: auth_headers_for(owner_user)
    expect(json_response.dig("employee", "allocated_percent")).to eq(0)
    expect(json_response.dig("employee", "active_load_points")).to eq(0)
    expect(json_response["allocations"]).to eq([])

    get "/api/v1/projects/#{project_id}", headers: auth_headers_for(owner_user)
    expect(json_response["delivery_status"]).to eq("completed")
    expect(json_response["members"]).to eq([])
    expect(json_response["released_members"].map { |m| m["id"] }).to eq([emp_worker.id])

    # 6. Non-owner worker CANNOT reopen completed project
    post "/api/v1/projects/#{project_id}/reopen",
         params: { reason: "Unauthorized reopen" }.to_json,
         headers: auth_headers_for(worker_user)
    expect(response).to have_http_status(:forbidden)

    # 7. Owner adds an enhancement task -> revokes completed project back to in_progress!
    post "/api/v1/tasks",
         params: { project_id: project_id, title: "Add SSO login", task_type: "enhancement", priority: "high" }.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:created)
    expect(json_response["task_type"]).to eq("enhancement")

    get "/api/v1/projects/#{project_id}", headers: auth_headers_for(owner_user)
    expect(json_response["delivery_status"]).to eq("in_progress")
    expect(json_response["reopen_count"]).to eq(1)
    expect(json_response["reopened_reason"]).to include("Add SSO login")

    # 8. Owner 1-click re-allocates previous delivery alumni
    post "/api/v1/projects/#{project_id}/members/reallocate-alumni",
         params: {}.to_json,
         headers: auth_headers_for(owner_user)
    expect(response).to have_http_status(:ok)
    expect(json_response["restored_count"]).to eq(1)
    expect(json_response["members"].map { |m| m["id"] }).to eq([emp_worker.id])
    expect(json_response["released_members"]).to eq([])
  end
end
