module Api
  module V1
    class TasksController < ApplicationController
      before_action :authenticate_user!

      def index
        render json: TaskService.list(
          {
            q: params[:q],
            project_id: params[:project_id],
            vertical: params[:vertical],
            status: params[:status],
            assignee_id: params[:assignee_id],
            priority: params[:priority],
            sort_by: params[:sort_by].presence || "created_at",
            order: params[:order].presence || "desc"
          },
          current_user: current_user
        )
      end

      def show
        task = find_accessible_task!(parse_id_param!(:id))
        render json: TaskSerializer.render(task)
      end

      def create
        body = json_body
        project_id = require_int(body, "project_id", min: 1)
        project = Project.find_by(id: project_id)
        unless project && ProjectAccessScope.can_view_project?(current_user, project)
          raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
        end
        if project.archived?
          raise ApiErrors::ConflictError.new("Cannot create tasks in an archived project. Restore it first.")
        end

        attrs = {
          project_id: project_id,
          title: require_string(body, "title", min: 2, max: 200),
          description: optional_string(body, "description", max: 3000),
          status: optional_enum(body, "status", Task::STATUSES, default: "todo"),
          priority: optional_enum(body, "priority", Task::PRIORITIES, default: "medium"),
          task_type: optional_enum(body, "task_type", Task::TASK_TYPES, default: "standard"),
          assignee_id: optional_int(body, "assignee_id", min: 1, default: nil),
          due_date: optional_date(body, "due_date")
        }

        probe = Task.new(project: project)
        unless current_ability.can?(:create, probe) || (project.completed? && ProjectAccessScope.can_manage_project?(current_user, project))
          raise ApiErrors::ForbiddenError.new("You can only add tasks to projects you own or are allocated to.")
        end

        if project.completed?
          if %w[enhancement escalation].include?(attrs[:task_type]) || body["reopen_project"] == true
            unless ProjectAccessScope.can_manage_project?(current_user, project)
              raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can reopen a completed project.")
            end
          else
            raise ApiErrors::ConflictError.new("This project is completed. Only the Project Owner can reopen it with an enhancement or escalation task.")
          end
        end

        unless ProjectAccessScope.can_manage_project?(current_user, project)
          if !attrs[:assignee_id].nil? && attrs[:assignee_id] != current_user.employee_id
            raise ApiErrors::ForbiddenError.new("Members can only assign new tasks to themselves.")
          end
          attrs[:assignee_id] = current_user.employee_id
        end

        render json: TaskService.create(attrs, actor: current_user), status: :created
      end

      def update
        task_id = parse_id_param!(:id)
        existing = find_accessible_task!(task_id)
        if existing.project.archived?
          raise ApiErrors::ConflictError.new("This project is archived. Restore it before modifying tasks.")
        end
        body = json_body

        can_full = current_ability.can?(:manage_full, existing)
        unless can_full
          unless current_ability.can?(:update_status, existing)
            raise ApiErrors::ForbiddenError.new("View only. You can only update status on tasks you are working on.")
          end

          keys = body.keys
          if keys.empty? || (keys - ["status"]).any?
            raise ApiErrors::ForbiddenError.new("You can only update the status of tasks assigned to or collaborated by you.")
          end
        end

        attrs = {}
        attrs[:project_id] = require_int(body, "project_id", min: 1) if body.key?("project_id")
        attrs[:assignee_id] = optional_int(body, "assignee_id", min: 1) if body.key?("assignee_id")
        attrs[:title] = require_string(body, "title", min: 2, max: 200) if body.key?("title")
        attrs[:description] = optional_string(body, "description", max: 3000) if body.key?("description")
        attrs[:status] = require_enum(body, "status", Task::STATUSES) if body.key?("status")
        attrs[:priority] = require_enum(body, "priority", Task::PRIORITIES) if body.key?("priority")
        attrs[:task_type] = require_enum(body, "task_type", Task::TASK_TYPES) if body.key?("task_type")
        attrs[:due_date] = optional_date(body, "due_date") if body.key?("due_date")

        render json: TaskService.update(task_id, attrs, actor: current_user)
      end

      def destroy
        task = find_accessible_task!(parse_id_param!(:id))
        if task.project.archived?
          raise ApiErrors::ConflictError.new("This project is archived. Restore it before deleting tasks.")
        end
        authorize! :manage_full, task

        TaskService.delete(task.id)
        head :no_content
      end

      def move
        task = find_accessible_task!(parse_id_param!(:id))
        body = json_body
        new_status = require_enum(body, "status", Task::STATUSES)
        board_position = body.key?("board_position") ? require_int(body, "board_position", min: 0) : 0

        render json: TaskBoardService.move!(
          task: task,
          new_status: new_status,
          board_position: board_position,
          actor: current_user
        )
      end

      def add_collaborator
        task = find_accessible_task!(parse_id_param!(:task_id))
        if task.project.archived?
          raise ApiErrors::ConflictError.new("This project is archived. Restore it before editing collaborators.")
        end
        authorize! :manage_full, task

        body = json_body
        employee_id = require_int(body, "employee_id", min: 1)

        render json: TaskService.add_collaborator(task.id, employee_id, actor_name: current_user.name),
               status: :created
      end

      def remove_collaborator
        task = find_accessible_task!(parse_id_param!(:task_id))
        if task.project.archived?
          raise ApiErrors::ConflictError.new("This project is archived. Restore it before editing collaborators.")
        end
        authorize! :manage_full, task

        render json: TaskService.remove_collaborator(
          task.id,
          parse_id_param!(:employee_id),
          actor_name: current_user.name
        )
      end

      def list_comments
        task = find_accessible_task!(parse_id_param!(:task_id))
        render json: TaskService.list_comments(task.id)
      end

      def add_comment
        task = find_accessible_task!(parse_id_param!(:task_id))
        probe = TaskComment.new(task: task, author_user: current_user)
        unless current_ability.can?(:create, probe)
          raise ApiErrors::ForbiddenError.new("Only project owners, members, or task participants can comment.")
        end

        body = json_body
        comment_body = require_string(body, "body", min: 1, max: 2000)

        render json: TaskService.add_comment(task.id, comment_body, user: current_user), status: :created
      end

      def delete_comment
        task = find_accessible_task!(parse_id_param!(:task_id))
        comment = TaskComment.find_by(id: parse_id_param!(:comment_id), task_id: task.id)
        raise ApiErrors::NotFoundError.new("Comment not found on this task.") unless comment

        authorize! :destroy, comment
        comment.destroy!
        head :no_content
      end

      def history
        task = find_accessible_task!(parse_id_param!(:task_id))
        limit = parse_query_int(:limit, default: 50, min: 1, max: 200)
        render json: TaskService.history(task.id, limit: limit)
      end

      private

      def find_accessible_task!(task_id)
        task = TaskService.find_detailed!(task_id)
        unless ProjectAccessScope.can_view_project?(current_user, task.project)
          raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.")
        end
        task
      end
    end
  end
end
