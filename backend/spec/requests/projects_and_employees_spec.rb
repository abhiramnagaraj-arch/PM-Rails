require "rails_helper"

RSpec.describe "Projects, Allocations, and Employees", type: :request do
  let!(:emp_pm) do
    Employee.create!(name: "Sharadhi VK", email: "pm@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:pm) do
    User.create!(email: emp_pm.email, name: emp_pm.name, password: "Avancer@2026", role: "admin", employee: emp_pm)
  end
  let!(:member) do
    User.create!(email: "member@avancerpi.local", name: "Member User", password: "Welcome@2026", role: "member")
  end

  describe "employees CRUD and workload math" do
    it "creates employee, auto-provisions member login, rejects duplicate email with 409" do
      post "/api/v1/employees",
           params: { name: "Jane Doe", email: "  JANE@AvancerPI.local ", role: "Cloud Lead", vertical: "cloud_native", capacity_limit: 5 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:created)
      expect(json_response["email"]).to eq("jane@avancerpi.local")
      expect(User.find_by(email: "jane@avancerpi.local")&.role).to eq("member")

      post "/api/v1/employees",
           params: { name: "Jane Two", email: "jane@avancerpi.local", role: "Engineer" }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:conflict)
      expect(json_response.dig("error", "code")).to eq("CONFLICT")
    end

    it "validates employee capacity range 1..50 with 422" do
      post "/api/v1/employees",
           params: { name: "Bad Cap", email: "bad@avancerpi.local", role: "Eng", capacity_limit: 99 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:unprocessable_content)
      expect(json_response.dig("error", "code")).to eq("VALIDATION_ERROR")
    end

    it "computes active_load_points, workload_status, and profile efficiency correctly" do
      emp = Employee.create!(name: "Girish Kumar", email: "girish@avancerpi.local", role: "Infrastructure Lead", vertical: "infrastructure", capacity_limit: 7)
      proj = Project.create!(name: "HCI Refresh", vertical: "infrastructure")
      ProjectMember.create!(project: proj, employee: emp, allocation_percent: 60)

      # Active load: high(3) + high(3) + medium(2) = 8 > 7 => 114% overloaded
      Task.create!(project: proj, assignee: emp, title: "T1", status: "todo", priority: "high")
      Task.create!(project: proj, assignee: emp, title: "T2", status: "in_progress", priority: "high")
      Task.create!(project: proj, assignee: emp, title: "T3", status: "todo", priority: "medium")
      # Completed task does not add to active load, but counts for efficiency (1/4 = 25%)
      Task.create!(project: proj, assignee: emp, title: "T4", status: "completed", priority: "low")

      get "/api/v1/employees/#{emp.id}/profile", headers: auth_headers_for(member)
      expect(response).to have_http_status(:ok)
      expect(json_response.dig("employee", "active_load_points")).to eq(8)
      expect(json_response.dig("employee", "workload_status")).to eq("overloaded")
      expect(json_response.dig("employee", "allocated_percent")).to eq(60)
      expect(json_response["efficiency_percent"]).to eq(25)
      expect(json_response["high_active_count"]).to eq(2)
      expect(json_response["medium_active_count"]).to eq(1)
      expect(json_response["low_active_count"]).to eq(0)
    end

    it "unassigns tasks (SET NULL) and removes allocations when employee is deleted" do
      emp = Employee.create!(name: "Temp Eng", email: "temp@avancerpi.local", role: "Engineer", vertical: "product")
      proj = Project.create!(name: "Proj A", vertical: "product")
      ProjectMember.create!(project: proj, employee: emp, allocation_percent: 50)
      task = Task.create!(project: proj, assignee: emp, title: "Keep me", status: "todo", priority: "low")

      delete "/api/v1/employees/#{emp.id}", headers: auth_headers_for(pm)
      expect(response).to have_http_status(:no_content)
      expect(task.reload.assignee_id).to be_nil
      expect(ProjectMember.where(employee_id: emp.id)).to be_empty
    end
  end

  describe "projects CRUD, M:N allocations, and cascade delete" do
    it "supports creating, updating, allocating multiple members without overwriting, and cascading delete" do
      post "/api/v1/projects",
           params: { name: "Veloce", description: "Migration suite", vertical: "product", due_date: (Date.today + 10).iso8601 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:created)
      project_id = json_response["id"]
      expect(json_response["health"]).to eq("empty")

      emp1 = Employee.create!(name: "Alpha", email: "alpha@avancerpi.local", role: "Eng", vertical: "product")
      emp2 = Employee.create!(name: "Beta", email: "beta@avancerpi.local", role: "Eng", vertical: "product")

      post "/api/v1/projects/#{project_id}/members",
           params: { employee_id: emp1.id, allocation_percent: 50 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:created)

      post "/api/v1/projects/#{project_id}/members",
           params: { employee_id: emp2.id, allocation_percent: 25 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:created)

      # Duplicate allocation -> 409
      post "/api/v1/projects/#{project_id}/members",
           params: { employee_id: emp1.id, allocation_percent: 80 }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:conflict)

      patch "/api/v1/projects/#{project_id}/members/#{emp1.id}",
            params: { allocation_percent: 70 }.to_json,
            headers: auth_headers_for(pm)
      expect(response).to have_http_status(:ok)
      expect(json_response["allocation_percent"]).to eq(70)

      # Add overdue task -> project health becomes at_risk
      t1 = Task.create!(project_id: project_id, assignee: emp1, title: "Low task", status: "todo", priority: "low", due_date: Date.today + 5)
      t2 = Task.create!(project_id: project_id, assignee: emp2, title: "High overdue", status: "todo", priority: "high", due_date: Date.today - 2)
      TaskCollaborator.create!(task: t2, employee: emp1)
      TaskComment.create!(task: t2, author_user: pm, author_name: pm.name, body: "Urgent")

      get "/api/v1/projects/#{project_id}", headers: auth_headers_for(member)
      expect(response).to have_http_status(:ok)
      expect(json_response["health"]).to eq("at_risk")
      expect(json_response.dig("counts", "overdue")).to eq(1)
      expect(json_response["members"].map { |m| m["name"] }).to eq(%w[Alpha Beta])
      # Project detail tasks sorted by priority DESC
      expect(json_response["tasks"].map { |t| t["priority"] }).to eq(%w[high low])

      # Cascade delete project deletes tasks, members, collaborators, comments
      delete "/api/v1/projects/#{project_id}", headers: auth_headers_for(pm)
      expect(response).to have_http_status(:no_content)
      expect(Task.where(id: [t1.id, t2.id])).to be_empty
      expect(ProjectMember.where(project_id: project_id)).to be_empty
      expect(TaskCollaborator.where(task_id: t2.id)).to be_empty
      expect(TaskComment.where(task_id: t2.id)).to be_empty
    end
  end
end
