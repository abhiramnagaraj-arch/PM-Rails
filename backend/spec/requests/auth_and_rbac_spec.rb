require "rails_helper"

RSpec.describe "Auth and RBAC", type: :request do
  let!(:super_admin) do
    User.create!(email: "admin@avancerpi.local", name: "System Admin", password: "Admin@2026", role: "super_admin")
  end
  let!(:emp_pm) do
    Employee.create!(name: "Sharadhi VK", email: "sharadhi.vk@avancerpi.local", role: "Project Manager", vertical: "leadership", capacity_limit: 8)
  end
  let!(:pm) do
    User.create!(email: emp_pm.email, name: emp_pm.name, password: "Avancer@2026", role: "admin", employee: emp_pm)
  end
  let!(:emp_member) do
    Employee.create!(name: "Aditya Karun", email: "aditya.karun@avancerpi.local", role: "Product Dev", vertical: "product", capacity_limit: 8)
  end
  let!(:member) do
    User.create!(email: emp_member.email, name: emp_member.name, password: "Welcome@2026", role: "member", employee: emp_member)
  end
  let!(:emp_other) do
    Employee.create!(name: "Arya Joshi", email: "arya.joshi@avancerpi.local", role: "Product Engineer", vertical: "product", capacity_limit: 8)
  end
  let!(:other_member) do
    User.create!(email: emp_other.email, name: emp_other.name, password: "Welcome@2026", role: "member", employee: emp_other)
  end

  describe "authentication guards" do
    it "returns 401 with uniform error JSON when unauthenticated" do
      get "/api/v1/projects", headers: json_headers
      expect(response).to have_http_status(:unauthorized)
      expect(json_response.dig("error", "code")).to eq("UNAUTHORIZED")
      expect(json_response.dig("error", "message")).to be_present
    end

    it "rejects tampered or expired tokens with 401" do
      get "/api/v1/auth/me", headers: json_headers(token: "not.a.valid.token")
      expect(response).to have_http_status(:unauthorized)
      expect(json_response.dig("error", "code")).to eq("UNAUTHORIZED")

      expired = JWT.encode(
        { sub: member.id.to_s, exp: 1.minute.ago.to_i },
        JwtService.secret,
        "HS256"
      )
      get "/api/v1/auth/me", headers: json_headers(token: expired)
      expect(response).to have_http_status(:unauthorized)
    end

    it "logs in with trimmed/lowercased email and returns JWT + 3-tier UserOut" do
      post "/api/v1/auth/login",
           params: { email: "  ADMIN@AvancerPI.LOCAL  ", password: "Admin@2026" }.to_json,
           headers: json_headers
      expect(response).to have_http_status(:ok)
      expect(json_response["token_type"]).to eq("bearer")
      expect(json_response["access_token"]).to be_present
      expect(json_response.dig("user", "can_manage")).to eq(true)
      expect(json_response.dig("user", "is_super_admin")).to eq(true)
      expect(json_response.dig("user", "role")).to eq("super_admin")
    end

    it "rejects wrong password with 401" do
      post "/api/v1/auth/login",
           params: { email: super_admin.email, password: "WrongPassword" }.to_json,
           headers: json_headers
      expect(response).to have_http_status(:unauthorized)
    end

    it "changes password and validates current & same password rules" do
      post "/api/v1/auth/change-password",
           params: { current_password: "Wrong", new_password: "NewPassword1!" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:bad_request)
      expect(json_response.dig("error", "code")).to eq("BAD_REQUEST")

      post "/api/v1/auth/change-password",
           params: { current_password: "Welcome@2026", new_password: "Welcome@2026" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:bad_request)

      post "/api/v1/auth/change-password",
           params: { current_password: "Welcome@2026", new_password: "NewPassword1!" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:ok)
      expect(member.reload.authenticate("NewPassword1!")).to be_truthy
    end
  end

  describe "3-tier RBAC hierarchy and instant revocation" do
    it "forbids members from listing users or changing roles" do
      get "/api/v1/auth/users", headers: auth_headers_for(member)
      expect(response).to have_http_status(:forbidden)
      expect(json_response.dig("error", "code")).to eq("FORBIDDEN")

      patch "/api/v1/auth/users/#{member.id}/role",
            params: { role: "admin" }.to_json,
            headers: auth_headers_for(pm)
      expect(response).to have_http_status(:forbidden)
    end

    it "allows admin to manage member accounts but forbids overriding super_admin or admin" do
      # Admin can list users & reset member password
      get "/api/v1/auth/users", headers: auth_headers_for(pm)
      expect(response).to have_http_status(:ok)

      post "/api/v1/auth/users/#{member.id}/reset-password",
           params: { new_password: "MemberReset@2026" }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:ok)

      # Admin CANNOT reset super_admin password or deactivate super_admin
      post "/api/v1/auth/users/#{super_admin.id}/reset-password",
           params: { new_password: "Hijack@2026" }.to_json,
           headers: auth_headers_for(pm)
      expect(response).to have_http_status(:forbidden)

      patch "/api/v1/auth/users/#{super_admin.id}/status",
            params: { is_active: false }.to_json,
            headers: auth_headers_for(pm)
      expect(response).to have_http_status(:forbidden)
    end

    it "prevents super_admin self-demotion and self-deactivation" do
      patch "/api/v1/auth/users/#{super_admin.id}/role",
            params: { role: "admin" }.to_json,
            headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:bad_request)

      patch "/api/v1/auth/users/#{super_admin.id}/status",
            params: { is_active: false }.to_json,
            headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:bad_request)
    end

    it "allows super_admin to override admin role, reset password, and immediately revoke deactivated token" do
      member_token = JwtService.encode(member)

      patch "/api/v1/auth/users/#{member.id}/role",
            params: { role: "admin" }.to_json,
            headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:ok)
      expect(json_response["role"]).to eq("admin")
      expect(json_response["can_manage"]).to eq(true)

      post "/api/v1/auth/users/#{member.id}/reset-password",
           params: { new_password: "ResetPass@2026" }.to_json,
           headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:ok)
      expect(member.reload.authenticate("ResetPass@2026")).to be_truthy

      patch "/api/v1/auth/users/#{member.id}/status",
            params: { is_active: false }.to_json,
            headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:ok)
      expect(json_response["is_active"]).to eq(false)

      get "/api/v1/auth/me", headers: json_headers(token: member_token)
      expect(response).to have_http_status(:unauthorized)

      patch "/api/v1/auth/users/#{member.id}/status",
            params: { is_active: "yes" }.to_json,
            headers: auth_headers_for(super_admin)
      expect(response).to have_http_status(:unprocessable_content)
      expect(json_response.dig("error", "code")).to eq("VALIDATION_ERROR")
    end

    it "uses live DB role instead of stale JWT role claim" do
      stale_admin_token = JwtService.encode(pm)
      pm.update!(role: "member")

      post "/api/v1/projects",
           params: { name: "Unauthorized Project" }.to_json,
           headers: json_headers(token: stale_admin_token)
      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "member task and comment restrictions" do
    let!(:allocated_project) { Project.create!(name: "Allocated Project", vertical: "product", owner: emp_pm, visibility: "public") }
    let!(:other_project) { Project.create!(name: "Other Project", vertical: "product", owner: emp_pm, visibility: "public") }
    let!(:member_task) do
      Task.create!(project: allocated_project, assignee: emp_member, title: "Member task", status: "todo", priority: "medium")
    end
    let!(:other_task) do
      Task.create!(project: other_project, assignee: emp_other, title: "Other task", status: "todo", priority: "high")
    end

    before do
      ProjectMember.create!(project: allocated_project, employee: emp_member, allocation_percent: 50)
      TaskCollaborator.create!(task: other_task, employee: emp_member)
    end

    it "allows member to create task only on allocated project and assigned to self" do
      post "/api/v1/tasks",
           params: { project_id: other_project.id, title: "Blocked task" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:forbidden)

      post "/api/v1/tasks",
           params: { project_id: allocated_project.id, title: "For someone else", assignee_id: emp_other.id }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:forbidden)

      post "/api/v1/tasks",
           params: { project_id: allocated_project.id, title: "My own task" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:created)
      expect(json_response["assignee_id"]).to eq(emp_member.id)
    end

    it "allows member to update ONLY status on own or collaborated task" do
      patch "/api/v1/tasks/#{member_task.id}",
            params: { status: "in_progress" }.to_json,
            headers: auth_headers_for(member)
      expect(response).to have_http_status(:ok)
      expect(json_response["status"]).to eq("in_progress")

      patch "/api/v1/tasks/#{other_task.id}",
            params: { status: "completed" }.to_json,
            headers: auth_headers_for(member)
      expect(response).to have_http_status(:ok)

      patch "/api/v1/tasks/#{member_task.id}",
            params: { status: "completed", title: "Hacked" }.to_json,
            headers: auth_headers_for(member)
      expect(response).to have_http_status(:forbidden)

      patch "/api/v1/tasks/#{member_task.id}",
            params: {}.to_json,
            headers: auth_headers_for(member)
      expect(response).to have_http_status(:forbidden)

      patch "/api/v1/tasks/#{member_task.id}",
            params: { status: "completed" }.to_json,
            headers: auth_headers_for(other_member)
      expect(response).to have_http_status(:forbidden)
    end

    it "allows member to delete only their own comments, owner/super_admin can delete any" do
      post "/api/v1/tasks/#{member_task.id}/comments",
           params: { body: "First comment" }.to_json,
           headers: auth_headers_for(member)
      expect(response).to have_http_status(:created)
      comment_id = json_response["id"]

      delete "/api/v1/tasks/#{member_task.id}/comments/#{comment_id}",
             headers: auth_headers_for(other_member)
      expect(response).to have_http_status(:forbidden)

      delete "/api/v1/tasks/#{member_task.id}/comments/#{comment_id}",
             headers: auth_headers_for(member)
      expect(response).to have_http_status(:no_content)

      post "/api/v1/tasks/#{member_task.id}/comments",
           params: { body: "Second comment" }.to_json,
           headers: auth_headers_for(member)
      second_id = json_response["id"]

      delete "/api/v1/tasks/#{member_task.id}/comments/#{second_id}",
             headers: auth_headers_for(pm)
      expect(response).to have_http_status(:no_content)
    end
  end
end
