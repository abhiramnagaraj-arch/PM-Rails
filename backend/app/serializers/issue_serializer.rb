module IssueSerializer
  module_function

  def render(issue, current_user: nil)
    project = issue.project
    archived = project&.archived? || false
    can_manage_proj = current_user && project ? ProjectAccessScope.can_manage_project?(current_user, project) : false
    can_participate_proj = current_user && project ? ProjectAccessScope.can_participate_in_project?(current_user, project) : false
    is_reporter = current_user ? issue.reporter_user_id == current_user.id : false
    is_assignee = current_user&.employee_id.present? && issue.assignee_id == current_user.employee_id

    {
      id: issue.id,
      project_id: issue.project_id,
      project_name: project&.name || "Unknown project",
      project_vertical: project&.vertical || "product",
      project_visibility: project&.visibility || "public",
      is_archived: archived,
      task_id: issue.task_id,
      task_title: issue.task&.title,
      reporter_user_id: issue.reporter_user_id,
      reporter_name: issue.reporter_name,
      assignee_id: issue.assignee_id,
      assignee_name: issue.assignee&.name,
      title: issue.title,
      description: issue.description,
      severity: issue.severity,
      status: issue.status,
      reopen_count: issue.reopen_count,
      resolved_at: issue.resolved_at&.utc&.iso8601,
      closed_at: issue.closed_at&.utc&.iso8601,
      created_at: issue.created_at&.utc&.iso8601,
      updated_at: issue.updated_at&.utc&.iso8601,
      can_manage_project: can_manage_proj,
      can_participate: can_participate_proj,
      can_edit: !archived && (can_manage_proj || is_reporter || is_assignee),
      can_reopen: !archived && issue.closed_or_resolved? && (can_participate_proj || is_reporter),
      can_comment: !archived && (can_participate_proj || is_reporter),
      can_promote: !archived && can_manage_proj,
      can_delete: !archived && can_manage_proj
    }
  end

  def render_comment(comment)
    {
      id: comment.id,
      issue_id: comment.issue_id,
      author_user_id: comment.author_user_id,
      author_name: comment.author_name,
      body: comment.body,
      created_at: comment.created_at&.utc&.iso8601
    }
  end
end
