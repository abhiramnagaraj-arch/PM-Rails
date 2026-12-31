module IssueService
  SEVERITY_CASE_SQL = "CASE WHEN issues.severity = 'critical' THEN 4 " \
                      "WHEN issues.severity = 'high' THEN 3 " \
                      "WHEN issues.severity = 'medium' THEN 2 " \
                      "WHEN issues.severity = 'low' THEN 1 ELSE 0 END".freeze

  module_function

  def detailed_scope
    Issue.joins(:project).includes(:project, :task, :assignee)
  end

  def find_accessible!(issue_id, user:)
    issue = detailed_scope.find_by(id: issue_id)
    unless issue && ProjectAccessScope.can_view_project?(user, issue.project)
      raise ApiErrors::NotFoundError.new("Issue with id #{issue_id} was not found.")
    end
    issue
  end

  def project_participant_ids(project)
    (project.active_project_members.pluck(:employee_id) + [project.owner_id]).compact.uniq
  end

  def validate_assignee!(project:, assignee_id:)
    return unless assignee_id

    raise ApiErrors::NotFoundError.new("Employee with id #{assignee_id} was not found.") unless Employee.exists?(id: assignee_id)
    unless project_participant_ids(project).include?(assignee_id.to_i)
      raise ApiErrors::ValidationError.new(
        "assignee_id: must belong to this project's active team or be the Project Owner",
        details: [{ field: "assignee_id", message: "must belong to this project's active team or be the Project Owner" }]
      )
    end
  end

  def list(user:, project_id: nil, task_id: nil, severity: nil, status: nil, assignee_id: nil, q: nil)
    if severity.present? && !Issue::SEVERITIES.include?(severity)
      raise ApiErrors::BadRequestError.new("Invalid severity '#{severity}'. Expected: critical, high, medium, low.")
    end
    if status.present? && !Issue::STATUSES.include?(status)
      raise ApiErrors::BadRequestError.new("Invalid status '#{status}'. Expected: open, in_progress, resolved, closed.")
    end

    scope = detailed_scope
    unless user.super_admin?
      scope = scope.where(project_id: ProjectAccessScope.visible_projects(user).select(:id))
    end

    scope = scope.where(project_id: project_id.to_i) if project_id.present?
    scope = scope.where(task_id: task_id.to_i) if task_id.present?
    scope = scope.where(severity: severity) if severity.present?
    scope = scope.where(status: status) if status.present?
    if assignee_id.present?
      scope = assignee_id == "unassigned" ? scope.where(assignee_id: nil) : scope.where(assignee_id: assignee_id.to_i)
    end
    if q.present? && q.strip.present?
      pattern = "%#{ActiveRecord::Base.sanitize_sql_like(q.strip)}%"
      scope = scope.where("issues.title ILIKE ? OR issues.description ILIKE ?", pattern, pattern)
    end

    scope.order(Arel.sql("#{SEVERITY_CASE_SQL} DESC, issues.created_at DESC, issues.id DESC")).map do |issue|
      IssueSerializer.render(issue, current_user: user)
    end
  end

  def create!(project_id:, attrs:, user:)
    project = Project.find_by(id: project_id)
    unless project && ProjectAccessScope.can_view_project?(user, project)
      raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
    end
    raise ApiErrors::ConflictError.new("Cannot raise issues in an archived project. Restore it first.") if project.archived?
    unless ProjectAccessScope.can_participate_in_project?(user, project)
      raise ApiErrors::ForbiddenError.new("Only the Project Owner, project members, or Super Admin can raise issues.")
    end

    if attrs[:task_id]
      linked_task = Task.find_by(id: attrs[:task_id])
      unless linked_task && linked_task.project_id == project.id
        raise ApiErrors::ValidationError.new(
          "task_id: must reference a task in the same project",
          details: [{ field: "task_id", message: "must reference a task in the same project" }]
        )
      end
    end

    validate_assignee!(project: project, assignee_id: attrs[:assignee_id])

    issue = Issue.create!(
      attrs.merge(
        project_id: project.id,
        reporter_user_id: user.id,
        reporter_name: user.name
      )
    )

    ActivityLogger.log(
      event_type: "issue_created",
      entity_type: "issue",
      entity_id: issue.id,
      summary: "#{user.name} raised #{issue.severity} issue '#{issue.title}' in #{project.name}"
    )

    NotificationService.notify_issue_event!(
      issue: issue,
      actor: user,
      event_type: "issue_created",
      title: "New #{issue.severity.capitalize} issue raised",
      message: "#{user.name} raised '#{issue.title}' in #{project.name}."
    )

    IssueSerializer.render(find_accessible!(issue.id, user: user), current_user: user)
  end

  def update!(issue_id:, attrs:, user:)
    issue = find_accessible!(issue_id, user: user)
    project = issue.project
    raise ApiErrors::ConflictError.new("This project is archived. Restore it before modifying issues.") if project.archived?

    can_edit = ProjectAccessScope.can_manage_project?(user, project) ||
               issue.reporter_user_id == user.id ||
               (user.employee_id.present? && issue.assignee_id == user.employee_id)
    unless can_edit
      raise ApiErrors::ForbiddenError.new("Only the Project Owner, reporter, assignee, or Super Admin can update this issue.")
    end

    if attrs.key?(:task_id) && attrs[:task_id]
      linked_task = Task.find_by(id: attrs[:task_id])
      unless linked_task && linked_task.project_id == project.id
        raise ApiErrors::ValidationError.new(
          "task_id: must reference a task in the same project",
          details: [{ field: "task_id", message: "must reference a task in the same project" }]
        )
      end
    end

    validate_assignee!(project: project, assignee_id: attrs[:assignee_id]) if attrs.key?(:assignee_id)

    old_status = issue.status
    old_severity = issue.severity
    old_assignee_id = issue.assignee_id
    old_title = issue.title

    if attrs.key?(:status) && attrs[:status] != old_status
      case attrs[:status]
      when "resolved"
        attrs = attrs.merge(resolved_at: Time.current)
      when "closed"
        attrs = attrs.merge(closed_at: Time.current)
      when "open", "in_progress"
        attrs = attrs.merge(resolved_at: nil, closed_at: nil)
      end
    end

    issue.update!(attrs)

    if attrs.key?(:status) && attrs[:status] != old_status
      label = attrs[:status].tr("_", " ").split.map(&:capitalize).join(" ")
      ActivityLogger.log(
        event_type: "issue_status",
        entity_type: "issue",
        entity_id: issue.id,
        summary: "#{user.name} moved issue '#{issue.title}' to #{label}"
      )
      NotificationService.notify_issue_event!(
        issue: issue,
        actor: user,
        event_type: "issue_status_changed",
        title: "Issue moved to #{label}",
        message: "#{user.name} moved '#{issue.title}' to #{label}."
      )
    end
    if attrs.key?(:severity) && attrs[:severity] != old_severity
      ActivityLogger.log(
        event_type: "issue_severity",
        entity_type: "issue",
        entity_id: issue.id,
        summary: "#{user.name} changed severity: #{old_severity.capitalize} → #{attrs[:severity].capitalize}"
      )
      NotificationService.notify_issue_event!(
        issue: issue,
        actor: user,
        event_type: "issue_severity_changed",
        title: "Issue severity changed to #{attrs[:severity].capitalize}",
        message: "#{user.name} changed '#{issue.title}' severity from #{old_severity.capitalize} to #{attrs[:severity].capitalize}."
      )
    end
    if attrs.key?(:assignee_id) && attrs[:assignee_id] != old_assignee_id
      emp_name = attrs[:assignee_id] ? Employee.find_by(id: attrs[:assignee_id])&.name : "Unassigned"
      ActivityLogger.log(
        event_type: "issue_assignee",
        entity_type: "issue",
        entity_id: issue.id,
        summary: "#{user.name} assigned issue to #{emp_name}"
      )
      NotificationService.notify_issue_event!(
        issue: issue,
        actor: user,
        event_type: "issue_assigned",
        title: "Issue assigned to #{emp_name}",
        message: "#{user.name} assigned '#{issue.title}' to #{emp_name}.",
        extra_employee_ids: [old_assignee_id]
      )
    end
    if attrs.key?(:title) && attrs[:title] != old_title
      ActivityLogger.log(
        event_type: "issue_updated",
        entity_type: "issue",
        entity_id: issue.id,
        summary: "#{user.name} renamed issue to '#{attrs[:title]}'"
      )
    end

    IssueSerializer.render(find_accessible!(issue.id, user: user), current_user: user)
  end

  def reopen!(issue_id:, user:, reason: nil)
    issue = find_accessible!(issue_id, user: user)
    project = issue.project
    raise ApiErrors::ConflictError.new("This project is archived. Restore it before reopening issues.") if project.archived?
    unless issue.closed_or_resolved?
      raise ApiErrors::BadRequestError.new("Only resolved or closed issues can be reopened.")
    end

    can_reopen = ProjectAccessScope.can_participate_in_project?(user, project) || issue.reporter_user_id == user.id
    unless can_reopen
      raise ApiErrors::ForbiddenError.new("You do not have permission to reopen this issue.")
    end

    issue.update!(
      status: "open",
      resolved_at: nil,
      closed_at: nil,
      reopen_count: issue.reopen_count + 1
    )

    clean_reason = reason.to_s.strip
    summary = "#{user.name} reopened issue '#{issue.title}'"
    summary += ": #{clean_reason}" if clean_reason.present?
    ActivityLogger.log(event_type: "issue_reopened", entity_type: "issue", entity_id: issue.id, summary: summary)

    NotificationService.notify_issue_event!(
      issue: issue,
      actor: user,
      event_type: "issue_reopened",
      title: "Issue reopened",
      message: summary
    )

    IssueSerializer.render(find_accessible!(issue.id, user: user), current_user: user)
  end

  def promote_to_task!(issue_id:, user:)
    issue = find_accessible!(issue_id, user: user)
    project = issue.project
    raise ApiErrors::ConflictError.new("This project is archived. Restore it first.") if project.archived?
    unless ProjectAccessScope.can_manage_project?(user, project)
      raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can promote an issue to an escalation task.")
    end

    priority = %w[critical high].include?(issue.severity) ? "high" : issue.severity
    task_payload = TaskService.create(
      {
        project_id: project.id,
        assignee_id: issue.assignee_id,
        title: issue.title,
        description: issue.description,
        status: "todo",
        priority: priority,
        task_type: "escalation"
      },
      actor: user
    )
    issue.update!(task_id: task_payload[:id]) if issue.task_id.nil?

    ActivityLogger.log(
      event_type: "issue_promoted",
      entity_type: "issue",
      entity_id: issue.id,
      summary: "#{user.name} promoted issue '#{issue.title}' to escalation task ##{task_payload[:id]}"
    )

    NotificationService.notify_issue_event!(
      issue: issue,
      actor: user,
      event_type: "issue_promoted",
      title: "Issue promoted to escalation task",
      message: "#{user.name} converted '#{issue.title}' into escalation task ##{task_payload[:id]}."
    )

    { issue: IssueSerializer.render(find_accessible!(issue.id, user: user), current_user: user), task: task_payload }
  end

  def delete!(issue_id:, user:)
    issue = find_accessible!(issue_id, user: user)
    raise ApiErrors::ConflictError.new("This project is archived. Restore it before deleting issues.") if issue.project.archived?
    unless ProjectAccessScope.can_manage_project?(user, issue.project)
      raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can delete issues.")
    end

    issue.destroy!
  end

  def list_comments(issue_id:, user:)
    issue = find_accessible!(issue_id, user: user)
    issue.issue_comments.order(created_at: :asc, id: :asc).map { |c| IssueSerializer.render_comment(c) }
  end

  def add_comment!(issue_id:, body:, user:)
    issue = find_accessible!(issue_id, user: user)
    raise ApiErrors::ConflictError.new("This project is archived. Restore it before commenting on issues.") if issue.project.archived?
    unless ProjectAccessScope.can_participate_in_project?(user, issue.project) || issue.reporter_user_id == user.id
      raise ApiErrors::ForbiddenError.new("Only project participants can comment on this issue.")
    end

    comment = IssueComment.create!(
      issue_id: issue.id,
      author_user_id: user.id,
      author_name: user.name,
      body: body
    )
    ActivityLogger.log(
      event_type: "issue_comment",
      entity_type: "issue",
      entity_id: issue.id,
      summary: "#{user.name} commented on issue '#{issue.title}'"
    )
    mentioned_user_ids = NotificationService.notify_comment_mentions!(
      body: body,
      actor: user,
      entity_type: "issue",
      entity_id: issue.id,
      entity_title: issue.title,
      project: issue.project,
      link_path: "/projects/#{issue.project_id}/issues/#{issue.id}"
    )
    NotificationService.notify_issue_event!(
      issue: issue,
      actor: user,
      event_type: "issue_comment",
      title: "New comment on issue",
      message: "#{user.name} commented on '#{issue.title}'.",
      exclude_user_ids: mentioned_user_ids
    )

    IssueSerializer.render_comment(comment)
  end

  def delete_comment!(issue_id:, comment_id:, user:)
    issue = find_accessible!(issue_id, user: user)
    comment = issue.issue_comments.find_by(id: comment_id)
    raise ApiErrors::NotFoundError.new("Comment not found on this issue.") unless comment

    unless comment.author_user_id == user.id || ProjectAccessScope.can_manage_project?(user, issue.project)
      raise ApiErrors::ForbiddenError.new("You can only delete your own comments.")
    end

    comment.destroy!
  end

  def history(issue_id:, user:, limit: 50)
    issue = find_accessible!(issue_id, user: user)
    ActivityLog
      .where(entity_type: "issue", entity_id: issue.id)
      .order(created_at: :desc, id: :desc)
      .limit(limit)
      .map { |log| ActivityLogSerializer.render(log) }
  end
end
