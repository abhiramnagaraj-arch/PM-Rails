module Api
  module V1
    class TasksController < ApplicationController
      before_action :authenticate_user!, except: %i[destroy add_collaborator remove_collaborator]
      before_action :require_manager!, only: %i[destroy add_collaborator remove_collaborator]

      def index
        render json: TaskService.list(
          q: params[:q],
          project_id: params[:project_id],
          vertical: params[:vertical],
          status: params[:status],
          assignee_id: params[:assignee_id],
          priority: params[:priority],
          sort_by: params[:sort_by].presence || "created_at",
          order: params[:order].presence || "desc"
        )
      end

      def show
        render json: TaskService.get(parse_id_param!(:id))
      end

      def create
        body = json_body
        attrs = {
          project_id: require_int(body, "project_id", min: 1),
          title: require_string(body, "title", min: 2, max: 200),
          description: optional_string(body, "description", max: 3000),
          status: optional_enum(body, "status", Task::STATUSES, default: "todo"),
          priority: optional_enum(body, "priority", Task::PRIORITIES, default: "medium"),
          assignee_id: optional_int(body, "assignee_id", min: 1, default: nil),
          due_date: optional_date(body, "due_date")
        }

        unless current_user.can_manage
          unless TaskService.employee_on_project?(attrs[:project_id], current_user.employee_id)
            raise ApiErrors::ForbiddenError.new("You can only add tasks to projects you are allocated to.")
          end
          if !attrs[:assignee_id].nil? && attrs[:assignee_id] != current_user.employee_id
            raise ApiErrors::ForbiddenError.new("Members can only assign new tasks to themselves.")
          end
          attrs[:assignee_id] = current_user.employee_id
        end

        render json: TaskService.create(attrs, actor_name: current_user.name), status: :created
      end

      def update
        task_id = parse_id_param!(:id)
        body = json_body

        unless current_user.can_manage
          existing = TaskService.find_detailed!(task_id)
          is_owner = existing.assignee_id.present? && existing.assignee_id == current_user.employee_id
          is_collab = current_user.employee_id.present? &&
                      existing.task_collaborators.any? { |c| c.employee_id == current_user.employee_id }
          unless is_owner || is_collab
            raise ApiErrors::ForbiddenError.new("View only. You can only update status on tasks you are working on.")
          end

          keys = body.keys
          if keys.empty? || (keys - ["status"]).any?
            raise ApiErrors::ForbiddenError.new("Members can only update the status of their own tasks.")
          end
        end

        attrs = {}
        attrs[:project_id] = require_int(body, "project_id", min: 1) if body.key?("project_id")
        attrs[:assignee_id] = optional_int(body, "assignee_id", min: 1) if body.key?("assignee_id")
        attrs[:title] = require_string(body, "title", min: 2, max: 200) if body.key?("title")
        attrs[:description] = optional_string(body, "description", max: 3000) if body.key?("description")
        attrs[:status] = require_enum(body, "status", Task::STATUSES) if body.key?("status")
        attrs[:priority] = require_enum(body, "priority", Task::PRIORITIES) if body.key?("priority")
        attrs[:due_date] = optional_date(body, "due_date") if body.key?("due_date")

        render json: TaskService.update(task_id, attrs, actor_name: current_user.name)
      end

      def destroy
        TaskService.delete(parse_id_param!(:id))
        head :no_content
      end

      def add_collaborator
        task_id = parse_id_param!(:task_id)
        body = json_body
        employee_id = require_int(body, "employee_id", min: 1)

        render json: TaskService.add_collaborator(task_id, employee_id, actor_name: current_user.name),
               status: :created
      end

      def remove_collaborator
        render json: TaskService.remove_collaborator(
          parse_id_param!(:task_id),
          parse_id_param!(:employee_id),
          actor_name: current_user.name
        )
      end

      def list_comments
        render json: TaskService.list_comments(parse_id_param!(:task_id))
      end

      def add_comment
        task_id = parse_id_param!(:task_id)
        body = json_body
        comment_body = require_string(body, "body", min: 1, max: 2000)

        render json: TaskService.add_comment(task_id, comment_body, user: current_user), status: :created
      end

      def delete_comment
        TaskService.delete_comment(
          parse_id_param!(:task_id),
          parse_id_param!(:comment_id),
          user: current_user
        )
        head :no_content
      end

      def history
        task_id = parse_id_param!(:task_id)
        limit = parse_query_int(:limit, default: 50, min: 1, max: 200)
        render json: TaskService.history(task_id, limit: limit)
      end
    end
  end
end
