module Api
  module V1
    class IssuesController < ApplicationController
      before_action :authenticate_user!

      def index
        render json: IssueService.list(
          user: current_user,
          project_id: params[:project_id],
          task_id: params[:task_id],
          severity: params[:severity],
          status: params[:status],
          assignee_id: params[:assignee_id],
          q: params[:q]
        )
      end

      def project_index
        project_id = parse_id_param!(:project_id)
        project = Project.find_by(id: project_id)
        unless project && ProjectAccessScope.can_view_project?(current_user, project)
          raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
        end

        render json: IssueService.list(user: current_user, project_id: project_id)
      end

      def create
        body = json_body
        attrs = {
          title: require_string(body, "title", min: 2, max: 200),
          description: optional_string(body, "description", max: 3000),
          task_id: optional_int(body, "task_id", min: 1),
          assignee_id: optional_int(body, "assignee_id", min: 1),
          severity: optional_enum(body, "severity", Issue::SEVERITIES, default: "medium"),
          status: optional_enum(body, "status", Issue::STATUSES, default: "open")
        }

        render json: IssueService.create!(
          project_id: parse_id_param!(:project_id),
          attrs: attrs,
          user: current_user
        ), status: :created
      end

      def show
        render json: IssueSerializer.render(IssueService.find_accessible!(parse_id_param!(:id), user: current_user), current_user: current_user)
      end

      def update
        body = json_body
        attrs = {}
        attrs[:title] = require_string(body, "title", min: 2, max: 200) if body.key?("title")
        attrs[:description] = optional_string(body, "description", max: 3000) if body.key?("description")
        attrs[:task_id] = optional_int(body, "task_id", min: 1) if body.key?("task_id")
        attrs[:assignee_id] = optional_int(body, "assignee_id", min: 1) if body.key?("assignee_id")
        attrs[:severity] = require_enum(body, "severity", Issue::SEVERITIES) if body.key?("severity")
        attrs[:status] = require_enum(body, "status", Issue::STATUSES) if body.key?("status")

        render json: IssueService.update!(issue_id: parse_id_param!(:id), attrs: attrs, user: current_user)
      end

      def reopen
        reason = optional_string(json_body, "reason", max: 280)
        render json: IssueService.reopen!(issue_id: parse_id_param!(:id), user: current_user, reason: reason)
      end

      def promote_to_task
        render json: IssueService.promote_to_task!(issue_id: parse_id_param!(:id), user: current_user), status: :created
      end

      def destroy
        IssueService.delete!(issue_id: parse_id_param!(:id), user: current_user)
        head :no_content
      end

      def list_comments
        render json: IssueService.list_comments(issue_id: parse_id_param!(:id), user: current_user)
      end

      def add_comment
        comment_body = require_string(json_body, "body", min: 1, max: 2000)
        render json: IssueService.add_comment!(issue_id: parse_id_param!(:id), body: comment_body, user: current_user), status: :created
      end

      def delete_comment
        IssueService.delete_comment!(
          issue_id: parse_id_param!(:id),
          comment_id: parse_id_param!(:comment_id),
          user: current_user
        )
        head :no_content
      end

      def history
        limit = parse_query_int(:limit, default: 50, min: 1, max: 200)
        render json: IssueService.history(issue_id: parse_id_param!(:id), user: current_user, limit: limit)
      end
    end
  end
end
