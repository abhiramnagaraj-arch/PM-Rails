require "rails_helper"

RSpec.describe "CanCanCan RBAC and Private/Public Project Visibility", type: :request do
  let!(:super_admin) do
    User.create!(email: "super@avancerpi.local", name: "System Admin", password: "Admin@2026", role: "super_admin")
  end
  let!(:emp_owner) do
    Employee.create!(name: "CEO Owner", email: "ceo@avancerpi.local", role: "Founder / CEO", vertical: "leadership")
  end
  let!(:owner_admin) do
    User.create!(email: emp_owner.email, name: emp_owner.name, password: "Avancer@2026", role: "admin", employee: emp_owner)
  end
  let!(:emp_other_admin) do
    Employee.create!(name: "Other PM", email: "other.pm@avancerpi.local", role: "Project Manager", vertical: "leadership")
  end
  let!(:other_admin) do
    User.create!(email: emp_other_admin.email, name: emp_other_admin.name, password: "Avancer@2026", role: "admin", employee: emp_other_admin)
  end
  let!(:emp_invited) do
    Employee.create!(name: "Invited Member", email: "invited@avancerpi.local", role: "Engineer", vertical: "product")
  end
  let!(:invited_member) do
    User.create!(email: emp_invited.email, name: emp_invited.name, password: "Welcome@2026", role: "member", employee: emp_invited)
  end
  let!(:emp_outsider) do
    Employee.create!(name: "Outsider", email: "outsider@avancerpi.local", role: "Engineer", vertical: "automation")
  end
  let!(:outsider) do
    User.create!(email: emp_outsider.email, name: emp_outsider.name, password: "Welcome@2026", role: "member", employee: emp_outsider)
  end

  it "prevents admin from overriding another admin account while super_admin can" do
    post "/api/v1/auth/users/#{owner_admin.id}/reset-password",
         params: { new_password: "NewPass@2026" }.to_json,
         headers: auth_headers_for(other_admin)
    expect(response).to have_http_status(:forbidden)

    post "/api/v1/auth/users/#{owner_admin.id}/reset-password",
         params: { new_password: "SuperOverride@2026" }.to_json,
         headers: auth_headers_for(super_admin)
    expect(response).to have_http_status(:ok)
    expect(owner_admin.reload.authenticate("SuperOverride@2026")).to be_truthy
  end

  it "strictly isolates private projects across projects, tasks, dashboard, search, activity, and employee profiles" do
    post "/api/v1/projects",
         params: {
           name: "Secret M&A Initiative",
           vertical: "product",
           visibility: "private",
           owner_id: emp_owner.id,
           member_ids: [emp_invited.id]
         }.to_json,
         headers: auth_headers_for(owner_admin)
    expect(response).to have_http_status(:created)
    priv_id = json_response["id"]
    expect(json_response["visibility"]).to eq("private")
    expect(json_response["owner_id"]).to eq(emp_owner.id)
    expect(json_response["members"].map { |m| m["id"] }).to eq([emp_invited.id])

    post "/api/v1/tasks",
         params: { project_id: priv_id, title: "Confidential due diligence", assignee_id: emp_invited.id, priority: "high" }.to_json,
         headers: auth_headers_for(owner_admin)
    expect(response).to have_http_status(:created)
    priv_task_id = json_response["id"]

    # Super admin, owner, and invited member CAN see the private project
    [super_admin, owner_admin, invited_member].each do |viewer|
      get "/api/v1/projects/#{priv_id}", headers: auth_headers_for(viewer)
      expect(response).to have_http_status(:ok)
    end

    # Outsider member AND non-member admin CANNOT see private project or anything inside it
    [outsider, other_admin].each do |viewer|
      get "/api/v1/projects", headers: auth_headers_for(viewer)
      expect(json_response.map { |p| p["id"] }).not_to include(priv_id)

      get "/api/v1/projects/#{priv_id}", headers: auth_headers_for(viewer)
      expect(response).to have_http_status(:not_found)

      get "/api/v1/tasks", headers: auth_headers_for(viewer)
      expect(json_response.map { |t| t["id"] }).not_to include(priv_task_id)

      get "/api/v1/tasks/#{priv_task_id}", headers: auth_headers_for(viewer)
      expect(response).to have_http_status(:not_found)

      get "/api/v1/dashboard/summary", headers: auth_headers_for(viewer)
      expect(json_response.dig("kpis", "total_projects")).to eq(0)
      expect(json_response.dig("kpis", "total_tasks")).to eq(0)

      get "/api/v1/search?q=Secret", headers: auth_headers_for(viewer)
      expect(json_response["projects"]).to eq([])
      expect(json_response["tasks"]).to eq([])

      get "/api/v1/activity?limit=20", headers: auth_headers_for(viewer)
      summaries = json_response.map { |a| a["summary"] }
      expect(summaries.none? { |s| s.include?("Secret M&A") || s.include?("Confidential") }).to eq(true)

      get "/api/v1/employees/#{emp_invited.id}/profile", headers: auth_headers_for(viewer)
      expect(json_response["allocations"]).to eq([])
      expect(json_response["tasks"]).to eq([])
    end
  end

  it "allows anyone to view a public project, but only owner or super_admin can edit/delete/manage crew" do
    pub = Project.create!(name: "Open Platform", vertical: "cloud_native", visibility: "public", owner: emp_owner)

    get "/api/v1/projects/#{pub.id}", headers: auth_headers_for(outsider)
    expect(response).to have_http_status(:ok)
    expect(json_response["can_manage_project"]).to eq(false)

    # Non-owner admin and outsider cannot edit or add members
    [other_admin, outsider].each do |viewer|
      patch "/api/v1/projects/#{pub.id}",
            params: { name: "Renamed" }.to_json,
            headers: auth_headers_for(viewer)
      expect(response).to have_http_status(:forbidden)

      post "/api/v1/projects/#{pub.id}/members",
           params: { employee_id: emp_outsider.id, allocation_percent: 50 }.to_json,
           headers: auth_headers_for(viewer)
      expect(response).to have_http_status(:forbidden)
    end

    # Owner and super_admin can manage
    patch "/api/v1/projects/#{pub.id}",
          params: { name: "Open Platform v2" }.to_json,
          headers: auth_headers_for(owner_admin)
    expect(response).to have_http_status(:ok)
    expect(json_response["can_manage_project"]).to eq(true)
  end
end
