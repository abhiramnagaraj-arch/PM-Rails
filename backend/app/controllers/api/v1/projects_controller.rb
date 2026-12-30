module Api
  module V1
    class ProjectsController < ApplicationController
      before_action :authenticate_user!

      def index
        render json: ProjectService.list(
          status: params[:status].presence,
          vertical: params[:vertical].presence,
          archived: params[:archived].presence,
          current_user: current_user
        )
      end

      def show
        render json: ProjectService.detail(parse_id_param!(:id), current_user: current_user)
      end

      def create
        authorize! :create, Project
        body = json_body
        attrs = {
          name: require_string(body, "name", min: 2, max: 160),
          description: optional_string(body, "description", max: 2000),
          vertical: optional_enum(body, "vertical", Employee::VERTICALS, default: "product"),
          status: optional_enum(body, "status", Project::STATUSES, default: "active"),
          visibility: optional_enum(body, "visibility", Project::VISIBILITIES, default: "public"),
          owner_id: body.key?("owner_id") ? optional_int(body, "owner_id", min: 1) : current_user.employee_id,
          due_date: optional_date(body, "due_date")
        }

        member_ids = []
        if body.key?("member_ids") && !body["member_ids"].nil?
          unless body["member_ids"].is_a?(Array) && body["member_ids"].all? { |id| id.is_a?(Integer) && id >= 1 }
            raise validation_error!("member_ids", "must be an array of positive integers")
          end
          member_ids = body["member_ids"].uniq
        end

        render json: ProjectService.create(attrs, member_ids: member_ids, current_user: current_user), status: :created
      end

      def update
        project_id = parse_id_param!(:id)
        project = find_accessible_project!(project_id)
        authorize! :update, project

        body = json_body
        attrs = {}
        attrs[:name] = require_string(body, "name", min: 2, max: 160) if body.key?("name")
        attrs[:description] = optional_string(body, "description", max: 2000) if body.key?("description")
        attrs[:vertical] = require_enum(body, "vertical", Employee::VERTICALS) if body.key?("vertical")
        if body.key?("status")
          requested_status = require_enum(body, "status", Project::STATUSES)
          if requested_status == "archived" && !project.archived?
            ProjectService.archive!(project, actor: current_user, reason: optional_string(body, "archive_reason", max: 280))
          elsif requested_status == "active" && project.archived?
            ProjectService.restore!(project, actor: current_user)
          end
        end
        attrs[:visibility] = require_enum(body, "visibility", Project::VISIBILITIES) if body.key?("visibility")
        attrs[:due_date] = optional_date(body, "due_date") if body.key?("due_date")
        if body.key?("owner_id")
          unless current_user.super_admin? || project.owned_by?(current_user)
            raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can change the owner.")
          end
          attrs[:owner_id] = optional_int(body, "owner_id", min: 1)
        end

        render json: ProjectService.update(project_id, attrs, current_user: current_user)
      end

      def destroy
        project_id = parse_id_param!(:id)
        project = find_accessible_project!(project_id)
        authorize! :destroy, project

        ProjectService.delete(project_id)
        head :no_content
      end

      def add_member
        project_id = parse_id_param!(:project_id)
        project = find_accessible_project!(project_id)
        authorize! :manage_members, project

        body = json_body
        employee_id = require_int(body, "employee_id", min: 1)
        allocation_percent = body.key?("allocation_percent") ? require_int(body, "allocation_percent", min: 5, max: 100) : 50

        render json: ProjectService.add_member(project_id, employee_id, allocation_percent), status: :created
      end

      def update_member
        project_id = parse_id_param!(:project_id)
        project = find_accessible_project!(project_id)
        authorize! :manage_members, project

        employee_id = parse_id_param!(:employee_id)
        body = json_body
        allocation_percent = require_int(body, "allocation_percent", min: 5, max: 100)

        render json: ProjectService.update_member(project_id, employee_id, allocation_percent)
      end

      def remove_member
        project_id = parse_id_param!(:project_id)
        project = find_accessible_project!(project_id)
        authorize! :manage_members, project

        ProjectService.remove_member(project_id, parse_id_param!(:employee_id))
        head :no_content
      end

      def reopen
        project_id = parse_id_param!(:id)
        project = find_accessible_project!(project_id)
        authorize! :reopen, project

        body = json_body
        reason = optional_string(body, "reason", max: 280)
        ProjectLifecycleService.reopen!(project, actor: current_user, reason: reason)

        render json: ProjectService.detail(project_id, current_user: current_user)
      end

      def archive
        project_id = parse_id_param!(:id)
        project = find_accessible_project!(project_id)
        authorize! :archive, project

        reason = optional_string(json_body, "reason", max: 280)
        ProjectService.archive!(project, actor: current_user, reason: reason)
        render json: ProjectService.detail(project_id, current_user: current_user)
      end

      def restore
        project_id = parse_id_param!(:id)
        project = find_accessible_project!(project_id)
        authorize! :restore, project

        ProjectService.restore!(project, actor: current_user)
        render json: ProjectService.detail(project_id, current_user: current_user)
      end

      def reallocate_alumni
        project_id = parse_id_param!(:project_id)
        project = find_accessible_project!(project_id)
        raise ApiErrors::ConflictError.new("Cannot modify allocations on an archived project. Restore it first.") if project.archived?
        authorize! :manage_members, project

        body = json_body
        employee_ids = nil
        if body.key?("employee_ids") && !body["employee_ids"].nil?
          unless body["employee_ids"].is_a?(Array) && body["employee_ids"].all? { |id| id.is_a?(Integer) && id >= 1 }
            raise validation_error!("employee_ids", "must be an array of positive integers")
          end
          employee_ids = body["employee_ids"].uniq
        end

        result = ProjectLifecycleService.reallocate_alumni!(project, employee_ids: employee_ids, actor_name: current_user.name)
        render json: ProjectService.detail(project_id, current_user: current_user).merge(restored_count: result[:restored_count])
      end

      private

      def find_accessible_project!(project_id)
        project = Project.find_by(id: project_id)
        unless project && ProjectAccessScope.can_view_project?(current_user, project)
          raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
        end
        project
      end
    end
  end
end
