module IssueSerializer
  module_function

  def render(issue)
    {
      id: issue.id,
      project_id: issue.project_id,
      project_name: issue.project&.name || "Unknown project",
      project_vertical: issue.project&.vertical || "product",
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
      updated_at: issue.updated_at&.utc&.iso8601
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
