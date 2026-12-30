require "rails_helper"

RSpec.describe "Tasks, Dashboard, Search, and Health", type: :request do
  let!(:emp_pm) do
    Employee.create!(name: "Sharadhi VK", email: "pm@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:pm) do
    User.create!(email: emp_pm.email, name: emp_pm.name, password: "Avancer@2026", role: "admin", employee: emp_pm)
  end
  let!(:emp1) do
    Employee.create!(name: "Kunal Sankannavar", email: "kunal@avancerpi.local", role: "Cloud Native Lead", vertical: "cloud_native", capacity_limit: 7)
  end
  let!(:emp2) do
    Employee.create!(name: "Danish Soudagar", email: "danish@avancerpi.local", role: "Engineer", vertical: "cloud_native", capacity_limit: 8)
  end
  let!(:proj) { Project.create!(name: "NKP Rollout", vertical: "cloud_native", owner: emp_pm) }
  let!(:empty_proj) { Project.create!(name: "Q1 Audit", vertical: "infrastructure", owner: emp_pm) }

  before do
    ProjectMember.create!(project: proj, employee: emp1, allocation_percent: 50)
  end

  it "returns 200 ok on public health and root endpoints" do
    get "/"
    expect(response).to have_http_status(:ok)
    expect(json_response["version"]).to eq("3.0.0")

    get "/api/v1/health"
    expect(response).to have_http_status(:ok)
    expect(json_response).to eq("status" => "ok", "database" => "connected")
  end

  it "sorts tasks by SQL priority CASE (not alphabetical) and keeps NULL due_dates last" do
    t_low = Task.create!(project: proj, title: "Low", priority: "low", status: "todo", due_date: nil)
    t_med = Task.create!(project: proj, title: "Med", priority: "medium", status: "todo", due_date: Date.today + 10)
    t_high = Task.create!(project: proj, title: "High", priority: "high", status: "todo", due_date: Date.today + 2)

    get "/api/v1/tasks?sort_by=priority&order=desc", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response.map { |t| t["id"] }).to eq([t_high.id, t_med.id, t_low.id])

    get "/api/v1/tasks?sort_by=due_date&order=asc", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response.map { |t| t["id"] }).to eq([t_high.id, t_med.id, t_low.id])

    get "/api/v1/tasks?sort_by=due_date&order=desc", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response.map { |t| t["id"] }).to eq([t_med.id, t_high.id, t_low.id])
  end

  it "rejects invalid task filter/sort parameters with 400 BAD_REQUEST" do
    get "/api/v1/tasks?status=unknown", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:bad_request)
    expect(json_response.dig("error", "code")).to eq("BAD_REQUEST")

    get "/api/v1/tasks?sort_by=invalid", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:bad_request)

    get "/api/v1/tasks?assignee_id=abc", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:bad_request)
  end

  it "manages collaborators (409 for owner/duplicate) and records task history" do
    post "/api/v1/tasks",
         params: { project_id: proj.id, assignee_id: emp1.id, title: "Setup ArgoCD", priority: "high" }.to_json,
         headers: auth_headers_for(pm)
    expect(response).to have_http_status(:created)
    task_id = json_response["id"]

    # Adding primary owner as collaborator -> 409
    post "/api/v1/tasks/#{task_id}/collaborators",
         params: { employee_id: emp1.id }.to_json,
         headers: auth_headers_for(pm)
    expect(response).to have_http_status(:conflict)

    # Add collaborator -> 201
    post "/api/v1/tasks/#{task_id}/collaborators",
         params: { employee_id: emp2.id }.to_json,
         headers: auth_headers_for(pm)
    expect(response).to have_http_status(:created)
    expect(json_response["collaborators"].map { |c| c["id"] }).to eq([emp2.id])

    # Duplicate collaborator -> 409
    post "/api/v1/tasks/#{task_id}/collaborators",
         params: { employee_id: emp2.id }.to_json,
         headers: auth_headers_for(pm)
    expect(response).to have_http_status(:conflict)

    # Multi-field update logs separate activity entries
    patch "/api/v1/tasks/#{task_id}",
          params: { status: "in_progress", priority: "medium", title: "Setup ArgoCD RBAC" }.to_json,
          headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)

    get "/api/v1/tasks/#{task_id}/history", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    event_types = json_response.map { |a| a["event_type"] }
    expect(event_types).to include("task_created", "task_collaborator", "task_status", "task_priority", "task_updated")

    delete "/api/v1/tasks/#{task_id}/collaborators/#{emp2.id}", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response["collaborators"]).to eq([])
  end

  it "returns dashboard summary with 4 core verticals, lead_name, and empty project edge case" do
    Task.create!(project: proj, assignee: emp1, title: "High todo", status: "todo", priority: "high", due_date: Date.today + 1)
    Task.create!(project: proj, assignee: nil, title: "Unassigned task", status: "todo", priority: "medium")

    get "/api/v1/dashboard/summary", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response.dig("kpis", "total_projects")).to eq(2)
    expect(json_response.dig("kpis", "unassigned_tasks")).to eq(1)
    expect(json_response["vertical_stats"].map { |v| v["vertical"] }).to eq(%w[product infrastructure automation cloud_native])

    cloud_stat = json_response["vertical_stats"].find { |v| v["vertical"] == "cloud_native" }
    expect(cloud_stat["lead_name"]).to eq("Kunal Sankannavar")

    empty_items = json_response.dig("needs_attention", "empty_projects")
    expect(empty_items.map { |p| p["id"] }).to include(empty_proj.id)
  end

  it "performs global search across projects, tasks, and employees" do
    Task.create!(project: proj, assignee: emp1, title: "Terraform Checkov gate", status: "todo", priority: "high")

    get "/api/v1/search?q=", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response["projects"]).to eq([])

    get "/api/v1/search?q=kunal", headers: auth_headers_for(pm)
    expect(response).to have_http_status(:ok)
    expect(json_response["employees"].map { |e| e["label"] }).to include("Kunal Sankannavar")
  end
end
