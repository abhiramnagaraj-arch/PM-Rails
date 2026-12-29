module Api
  module V1
    class ProjectsController < ApplicationController
      before_action :authenticate_user!, only: %i[index show]
      before_action :require_manager!, except: %i[index show]

      def index
        render json: ProjectService.list(
          status: params[:status].presence,
          vertical: params[:vertical].presence
        )
      end

      def show
        render json: ProjectService.detail(parse_id_param!(:id))
      end

      def create
        body = json_body
        attrs = {
          name: require_string(body, "name", min: 2, max: 160),
          description: optional_string(body, "description", max: 2000),
          vertical: optional_enum(body, "vertical", Employee::VERTICALS, default: "product"),
          status: optional_enum(body, "status", Project::STATUSES, default: "active"),
          due_date: optional_date(body, "due_date")
        }
        render json: ProjectService.create(attrs), status: :created
      end

      def update
        project_id = parse_id_param!(:id)
        body = json_body
        attrs = {}
        attrs[:name] = require_string(body, "name", min: 2, max: 160) if body.key?("name")
        attrs[:description] = optional_string(body, "description", max: 2000) if body.key?("description")
        attrs[:vertical] = require_enum(body, "vertical", Employee::VERTICALS) if body.key?("vertical")
        attrs[:status] = require_enum(body, "status", Project::STATUSES) if body.key?("status")
        attrs[:due_date] = optional_date(body, "due_date") if body.key?("due_date")

        render json: ProjectService.update(project_id, attrs)
      end

      def destroy
        ProjectService.delete(parse_id_param!(:id))
        head :no_content
      end

      def add_member
        project_id = parse_id_param!(:project_id)
        body = json_body
        employee_id = require_int(body, "employee_id", min: 1)
        allocation_percent = body.key?("allocation_percent") ? require_int(body, "allocation_percent", min: 5, max: 100) : 50

        render json: ProjectService.add_member(project_id, employee_id, allocation_percent), status: :created
      end

      def update_member
        project_id = parse_id_param!(:project_id)
        employee_id = parse_id_param!(:employee_id)
        body = json_body
        allocation_percent = require_int(body, "allocation_percent", min: 5, max: 100)

        render json: ProjectService.update_member(project_id, employee_id, allocation_percent)
      end

      def remove_member
        ProjectService.remove_member(parse_id_param!(:project_id), parse_id_param!(:employee_id))
        head :no_content
      end
    end
  end
end
