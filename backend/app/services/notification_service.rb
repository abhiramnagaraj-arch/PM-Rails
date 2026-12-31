module NotificationService
  module_function

  def deliver!(recipient_users:, actor:, event_type:, entity_type:, entity_id:, title:, message:, link_path: nil, project: nil)
    unique_users = Array(recipient_users).compact.uniq(&:id)
    rows = []
    now = Time.current

    unique_users.each do |user|
      next unless user.is_active
      next if actor && user.id == actor.id
      next if project && !ProjectAccessScope.can_view_project?(user, project)

      rows << {
        recipient_user_id: user.id,
        actor_user_id: actor&.id,
        event_type: event_type.to_s[0, 40],
        entity_type: entity_type.to_s[0, 32],
        entity_id: entity_id,
        title: title.to_s[0, 160],
        message: message.to_s[0, 280],
        link_path: link_path&.to_s&.[](0, 255),
        created_at: now
      }
    end

    Notification.insert_all!(rows) if rows.any?
    rows.length
  end

  def user_for_employee(employee_id)
    return nil if employee_id.nil?

    User.find_by(employee_id: employee_id, is_active: true)
  end

  def notify_task_assigned!(task:, actor:, reassigned: false)
    recipient = user_for_employee(task.assignee_id)
    return unless recipient

    project = task.project
    event_type = reassigned ? "task_reassigned" : "task_assigned"
    title = reassigned ? "Task reassigned to you" : "New task assigned to you"
    deliver!(
      recipient_users: [recipient],
      actor: actor,
      event_type: event_type,
      entity_type: "task",
      entity_id: task.id,
      title: title,
      message: "#{actor&.name || 'Someone'} assigned '#{task.title}' in #{project&.name}.",
      link_path: "/projects/#{task.project_id}/tasks/#{task.id}",
      project: project
    )
  end

  def notify_task_status_changed!(task:, actor:, old_status:, new_status:)
    return if old_status == new_status

    project = task.project
    emp_ids = [task.assignee_id, project&.owner_id] + task.task_collaborators.pluck(:employee_id)
    recipients = User.where(employee_id: emp_ids.compact.uniq, is_active: true).to_a

    status_label = new_status.to_s.tr("_", " ").split.map(&:capitalize).join(" ")
    deliver!(
      recipient_users: recipients,
      actor: actor,
      event_type: "task_status_changed",
      entity_type: "task",
      entity_id: task.id,
      title: "Task moved to #{status_label}",
      message: "#{actor&.name || 'Someone'} moved '#{task.title}' to #{status_label}.",
      link_path: "/projects/#{task.project_id}/tasks/#{task.id}",
      project: project
    )
  end

  def notify_comment_mentions!(body:, actor:, entity_type:, entity_id:, entity_title:, project:, link_path:)
    mentioned = MentionParser.extract_users(body)
    return [] if mentioned.empty?

    eligible = mentioned.select do |user|
      user.is_active &&
        !(actor && user.id == actor.id) &&
        !(project && !ProjectAccessScope.can_view_project?(user, project))
    end
    return [] if eligible.empty?

    deliver!(
      recipient_users: eligible,
      actor: actor,
      event_type: "comment_mention",
      entity_type: entity_type,
      entity_id: entity_id,
      title: "You were mentioned in a comment",
      message: "#{actor&.name || 'Someone'} mentioned you on '#{entity_title}'.",
      link_path: link_path,
      project: project
    )

    eligible.map(&:id)
  end

  def notify_project_lifecycle!(project:, actor:, event_type:, title:, message:)
    emp_ids = project.project_members.pluck(:employee_id) + [project.owner_id]
    recipients = User.where(employee_id: emp_ids.compact.uniq, is_active: true).to_a

    deliver!(
      recipient_users: recipients,
      actor: actor,
      event_type: event_type,
      entity_type: "project",
      entity_id: project.id,
      title: title,
      message: message,
      link_path: "/projects/#{project.id}",
      project: project
    )
  end

  def notify_issue_event!(issue:, actor:, event_type:, title:, message:, extra_employee_ids: [], exclude_user_ids: [])
    project = issue.project
    emp_ids = project.active_project_members.pluck(:employee_id) + [project.owner_id, issue.assignee_id] + Array(extra_employee_ids)
    recipients = User.where(employee_id: emp_ids.compact.uniq, is_active: true).to_a
    if issue.reporter_user_id
      reporter = User.find_by(id: issue.reporter_user_id, is_active: true)
      recipients << reporter if reporter
    end
    excluded = Array(exclude_user_ids).compact
    recipients.reject! { |u| excluded.include?(u.id) } if excluded.any?

    deliver!(
      recipient_users: recipients,
      actor: actor,
      event_type: event_type,
      entity_type: "issue",
      entity_id: issue.id,
      title: title,
      message: message,
      link_path: "/projects/#{issue.project_id}/issues/#{issue.id}",
      project: project
    )
  end

  def list_for(user:, unread_only: false, limit: 30)
    scope = user.notifications.includes(:actor_user).recent_first
    scope = scope.unread if unread_only
    scope.limit(limit).map { |n| NotificationSerializer.render(n) }
  end

  def unread_count_for(user:)
    user.notifications.unread.count
  end

  def mark_read!(user:, notification_id:)
    notification = user.notifications.find_by(id: notification_id)
    raise ApiErrors::NotFoundError.new("Notification not found.") unless notification

    notification.update!(read_at: Time.current) if notification.read_at.nil?
    NotificationSerializer.render(notification)
  end

  def mark_all_read!(user:)
    updated = user.notifications.unread.update_all(read_at: Time.current)
    { marked_read: updated, unread_count: 0 }
  end
end
