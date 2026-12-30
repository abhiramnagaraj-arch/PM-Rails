module TaskService
  VALID_SORT_FIELDS = %w[created_at priority due_date board_position].freeze
  VALID_SORT_ORDERS = %w[asc desc].freeze
  VALID_STATUSES = Task::STATUSES
  VALID_PRIORITIES = Task::PRIORITIES

  PRIORITY_CASE_SQL = "CASE WHEN tasks.priority = 'high' THEN 3 " \
                      "WHEN tasks.priority = 'medium' THEN 2 " \
                      "WHEN tasks.priority = 'low' THEN 1 ELSE 0 END".freeze

  module_function

  def detailed_scope
    Task.joins(:project).includes(:project, :assignee, task_collaborators: :employee)
  end

  def find_detailed!(task_id)
    detailed_scope.find_by(id: task_id) ||
      raise(ApiErrors::NotFoundError.new("Task with id #{task_id} was not found."))
  end

  def query_tasks(q: nil, project_id: nil, vertical: nil, status: nil, assignee_id: nil,
                  priority: nil, sort_by: "created_at", order: "desc", limit: nil, current_user: nil)
    if status.present? && !VALID_STATUSES.include?(status)
      raise ApiErrors::BadRequestError.new(
        "Invalid status filter '#{status}'. Expected one of: todo, in_progress, review, completed."
      )
    end
    if priority.present? && !VALID_PRIORITIES.include?(priority)
      raise ApiErrors::BadRequestError.new(
        "Invalid priority filter '#{priority}'. Expected one of: low, medium, high."
      )
    end
    unless VALID_SORT_FIELDS.include?(sort_by)
      raise ApiErrors::BadRequestError.new(
        "Invalid sort_by '#{sort_by}'. Expected one of: created_at, priority, due_date."
      )
    end
    order_norm = order.to_s.downcase
    unless VALID_SORT_ORDERS.include?(order_norm)
      raise ApiErrors::BadRequestError.new(
        "Invalid sort order '#{order}'. Expected 'asc' or 'desc'."
      )
    end

    if project_id.present?
      pid = Integer(project_id, exception: false)
      raise ApiErrors::BadRequestError.new("project_id must be a positive integer.") if pid.nil? || pid < 1
    end

    if assignee_id.present? && assignee_id != "unassigned"
      aid = Integer(assignee_id, exception: false)
      unless aid && aid >= 1 && assignee_id.to_s.match?(/\A\d+\z/)
        raise ApiErrors::BadRequestError.new("assignee_id must be a positive integer or 'unassigned'.")
      end
    end

    scope = detailed_scope
    if current_user && !current_user.super_admin?
      scope = scope.where(project_id: ProjectAccessScope.visible_projects(current_user).select(:id))
    end

    if q.present? && q.strip.present?
      pattern = "%#{ActiveRecord::Base.sanitize_sql_like(q.strip)}%"
      scope = scope.where("tasks.title ILIKE ? OR tasks.description ILIKE ?", pattern, pattern)
    end

    scope = scope.where(project_id: project_id.to_i) if project_id.present?
    scope = scope.where(projects: { vertical: vertical }) if vertical.present?
    scope = scope.where(status: status) if status.present?

    if assignee_id.present?
      scope = assignee_id == "unassigned" ? scope.where(assignee_id: nil) : scope.where(assignee_id: assignee_id.to_i)
    end

    scope = scope.where(priority: priority) if priority.present?

    dir = order_norm == "asc" ? "ASC" : "DESC"
    scope =
      case sort_by
      when "priority"
        scope.order(Arel.sql("#{PRIORITY_CASE_SQL} #{dir}, tasks.created_at DESC, tasks.id DESC"))
      when "board_position"
        scope.order(Arel.sql("tasks.board_position ASC, tasks.created_at DESC, tasks.id DESC"))
      when "due_date"
        scope.order(
          Arel.sql("CASE WHEN tasks.due_date IS NULL THEN 1 ELSE 0 END ASC, tasks.due_date #{dir}, tasks.id DESC")
        )
      else
        scope.order(Arel.sql("tasks.created_at #{dir}, tasks.id DESC"))
      end

    scope = scope.limit(limit) if limit
    scope.to_a
  end

  def list(params, current_user: nil)
    query_tasks(**params, current_user: current_user).map { |t| TaskSerializer.render(t) }
  end

  def get(task_id)
    TaskSerializer.render(find_detailed!(task_id))
  end

  def employee_on_project?(project_id, employee_id)
    return false if employee_id.nil?

    ProjectMember.exists?(project_id: project_id, employee_id: employee_id)
  end

  def validate_references!(project_id: nil, assignee_id: nil)
    if project_id && !Project.exists?(id: project_id)
      raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
    end
    if assignee_id && !Employee.exists?(id: assignee_id)
      raise ApiErrors::NotFoundError.new("Employee with id #{assignee_id} was not found.")
    end
  end

  def create(attrs, actor: nil, actor_name: nil)
    validate_references!(project_id: attrs[:project_id], assignee_id: attrs[:assignee_id])
    who = actor ? actor.name : actor_name.to_s
    project = Project.find(attrs[:project_id])

    if attrs[:status] == "completed"
      attrs = attrs.merge(
        completed_at: Time.current,
        completed_load_points: ProjectLifecycleService.weight_for(attrs[:priority] || "medium")
      )
    end

    if project.completed? && actor && %w[enhancement escalation].include?(attrs[:task_type].to_s)
      ProjectLifecycleService.reopen!(
        project,
        actor: actor,
        reason: "#{attrs[:task_type].to_s.capitalize} task: #{attrs[:title]}"
      )
    end

    attrs = attrs.merge(
      board_position: TaskBoardService.next_position_for(
        project_id: attrs[:project_id],
        status: attrs[:status] || "todo"
      )
    )

    task = Task.create!(attrs)
    ActivityLogger.log(
      event_type: "task_created",
      entity_type: "task",
      entity_id: task.id,
      summary: "#{who} created #{task.task_type == 'standard' ? '' : task.task_type + ' '}task '#{task.title}'".squeeze(" ")
    )
    NotificationService.notify_task_assigned!(task: task, actor: actor, reassigned: false) if task.assignee_id.present?
    lifecycle = ProjectLifecycleService.sync_after_task_change!(project.reload, actor_name: who)
    TaskSerializer.render(find_detailed!(task.id)).merge(project_lifecycle: lifecycle)
  end

  def update(task_id, attrs, actor: nil, actor_name: nil)
    task = Task.find_by(id: task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless task

    who = actor ? actor.name : actor_name.to_s
    project = task.project
    old_status = task.status
    old_priority = task.priority
    old_assignee_id = task.assignee_id
    old_due = task.due_date
    old_title = task.title

    validate_references!(project_id: attrs[:project_id]) if attrs.key?(:project_id) && attrs[:project_id]
    validate_references!(assignee_id: attrs[:assignee_id]) if attrs.key?(:assignee_id) && attrs[:assignee_id]

    new_status = attrs.key?(:status) ? attrs[:status] : old_status
    new_priority = attrs.key?(:priority) ? attrs[:priority] : old_priority

    # Reopening a completed task on a completed project revokes the project (Owner / Super Admin only)
    if project.completed? && old_status == "completed" && new_status != "completed"
      if actor && !ProjectAccessScope.can_manage_project?(actor, project)
        raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can reopen tasks on a completed project.")
      end
      if actor
        ProjectLifecycleService.reopen!(
          project,
          actor: actor,
          reason: "Reopened task '#{task.title}'"
        )
      end
    end

    if old_status != "completed" && new_status == "completed"
      attrs = attrs.merge(completed_at: Time.current, completed_load_points: ProjectLifecycleService.weight_for(new_priority))
    elsif old_status == "completed" && new_status != "completed"
      attrs = attrs.merge(completed_at: nil, completed_load_points: nil)
    end

    task.update!(attrs)

    if attrs.key?(:status) && attrs[:status] != old_status
      label = attrs[:status].to_s.tr("_", " ").split.map(&:capitalize).join(" ")
      ActivityLogger.log(
        event_type: "task_status",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{who} moved '#{task.title}' to #{label}"
      )
      NotificationService.notify_task_status_changed!(task: task, actor: actor, old_status: old_status, new_status: attrs[:status])
    end
    if attrs.key?(:priority) && attrs[:priority] != old_priority
      ActivityLogger.log(
        event_type: "task_priority",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{who} changed priority: #{old_priority.capitalize} → #{attrs[:priority].capitalize}"
      )
    end
    if attrs.key?(:assignee_id) && attrs[:assignee_id] != old_assignee_id
      new_emp = attrs[:assignee_id] ? Employee.find_by(id: attrs[:assignee_id]) : nil
      target_label = new_emp ? new_emp.name : "Unassigned"
      ActivityLogger.log(
        event_type: "task_assignee",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{who} reassigned owner to #{target_label}"
      )
      NotificationService.notify_task_assigned!(task: task, actor: actor, reassigned: old_assignee_id.present?) if task.assignee_id.present?
    end
    if attrs.key?(:due_date) && attrs[:due_date] != old_due
      due_label = attrs[:due_date] ? attrs[:due_date].iso8601 : "no due date"
      ActivityLogger.log(
        event_type: "task_due_date",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{who} updated due date to #{due_label}"
      )
    end
    if attrs.key?(:title) && attrs[:title] != old_title
      ActivityLogger.log(
        event_type: "task_updated",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{who} renamed task to '#{attrs[:title]}'"
      )
    end

    load_delta = if attrs.key?(:status) && attrs[:status] != old_status
                   ProjectLifecycleService.compute_load_delta(
                     employee_id: task.assignee_id,
                     old_status: old_status,
                     old_priority: old_priority,
                     new_status: new_status,
                     new_priority: new_priority
                   )
                 end

    lifecycle = ProjectLifecycleService.sync_after_task_change!(task.project.reload, actor_name: who)
    payload = TaskSerializer.render(find_detailed!(task.id))
    payload[:load_delta] = load_delta if load_delta
    payload[:project_lifecycle] = lifecycle
    payload
  end

  def delete(task_id)
    task = Task.find_by(id: task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless task

    task.destroy!
  end

  def add_collaborator(task_id, employee_id, actor_name:)
    task = Task.find_by(id: task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless task

    employee = EmployeeService.find!(employee_id)
    if task.assignee_id == employee.id
      raise ApiErrors::ConflictError.new("#{employee.name} is already the primary owner of this task.")
    end
    if TaskCollaborator.exists?(task_id: task.id, employee_id: employee.id)
      raise ApiErrors::ConflictError.new("#{employee.name} is already collaborating on this task.")
    end

    TaskCollaborator.create!(task_id: task.id, employee_id: employee.id)
    ActivityLogger.log(
      event_type: "task_collaborator",
      entity_type: "task",
      entity_id: task.id,
      summary: "#{actor_name} added #{employee.name} to '#{task.title}'"
    )
    get(task.id)
  end

  def remove_collaborator(task_id, employee_id, actor_name:)
    task = Task.find_by(id: task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless task

    link = TaskCollaborator.find_by(task_id: task.id, employee_id: employee_id)
    raise ApiErrors::NotFoundError.new("Collaborator not found on this task.") unless link

    emp_name = link.employee&.name || "member ##{employee_id}"
    link.destroy!
    ActivityLogger.log(
      event_type: "task_collaborator",
      entity_type: "task",
      entity_id: task.id,
      summary: "#{actor_name} removed #{emp_name} from '#{task.title}'"
    )
    get(task.id)
  end

  def list_comments(task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless Task.exists?(id: task_id)

    TaskComment
      .where(task_id: task_id)
      .order(created_at: :asc, id: :asc)
      .map { |c| TaskCommentSerializer.render(c) }
  end

  def add_comment(task_id, body, user:)
    task = Task.find_by(id: task_id)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless task

    comment = TaskComment.create!(
      task_id: task.id,
      author_user_id: user.id,
      author_name: user.name,
      body: body
    )
    ActivityLogger.log(
      event_type: "task_comment",
      entity_type: "task",
      entity_id: task.id,
      summary: "#{user.name} commented on '#{task.title}'"
    )
    NotificationService.notify_comment_mentions!(
      body: body,
      actor: user,
      entity_type: "task",
      entity_id: task.id,
      entity_title: task.title,
      project: task.project,
      link_path: "/projects/#{task.project_id}/tasks/#{task.id}"
    )
    TaskCommentSerializer.render(comment)
  end

  def delete_comment(task_id, comment_id, user:)
    comment = TaskComment.find_by(id: comment_id, task_id: task_id)
    raise ApiErrors::NotFoundError.new("Comment not found on this task.") unless comment

    if !user.can_manage && comment.author_user_id != user.id
      raise ApiErrors::ForbiddenError.new("You can only delete your own comments.")
    end

    comment.destroy!
  end

  def history(task_id, limit: 50)
    raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.") unless Task.exists?(id: task_id)

    ActivityLog
      .where(entity_type: "task", entity_id: task_id)
      .order(created_at: :desc, id: :desc)
      .limit(limit)
      .map { |log| ActivityLogSerializer.render(log) }
  end
end
