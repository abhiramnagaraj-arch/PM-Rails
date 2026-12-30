module TaskBoardService
  module_function

  def next_position_for(project_id:, status:)
    max_pos = Task.where(project_id: project_id, status: status).maximum(:board_position)
    max_pos.nil? ? 0 : max_pos + 1
  end

  # Atomically move a task to target (status, board_position) with strict server-side permission checks.
  def move!(task:, new_status:, board_position:, actor:)
    project = task.project
    raise ApiErrors::ConflictError.new("This project is archived. Restore it before moving tasks.") if project.archived?

    ability = Ability.new(actor)
    unless ability.can?(:update_status, task)
      raise ApiErrors::ForbiddenError.new("You do not have permission to move this task.")
    end

    old_status = task.status
    old_priority = task.priority
    old_position = task.board_position

    if project.completed? && old_status == "completed" && new_status != "completed"
      unless ProjectAccessScope.can_manage_project?(actor, project)
        raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can reopen tasks on a completed project.")
      end
      ProjectLifecycleService.reopen!(project, actor: actor, reason: "Reopened task '#{task.title}'")
    end

    ActiveRecord::Base.transaction do
      project.lock!

      if old_status == new_status
        siblings = Task.where(project_id: project.id, status: new_status)
                       .where.not(id: task.id)
                       .order(board_position: :asc, id: :asc)
                       .to_a
        clamped = [[board_position, 0].max, siblings.length].min
        siblings.insert(clamped, task)
        siblings.each_with_index do |item, idx|
          item.update_columns(board_position: idx, updated_at: Time.current) if item.board_position != idx
        end
      else
        # Re-index old column
        old_siblings = Task.where(project_id: project.id, status: old_status)
                           .where.not(id: task.id)
                           .order(board_position: :asc, id: :asc)
                           .to_a
        old_siblings.each_with_index do |item, idx|
          item.update_columns(board_position: idx) if item.board_position != idx
        end

        # Insert into new column at requested position
        new_siblings = Task.where(project_id: project.id, status: new_status)
                           .order(board_position: :asc, id: :asc)
                           .to_a
        clamped = [[board_position, 0].max, new_siblings.length].min
        new_siblings.insert(clamped, task)

        attrs = { status: new_status, board_position: clamped, updated_at: Time.current }
        if old_status != "completed" && new_status == "completed"
          attrs[:completed_at] = Time.current
          attrs[:completed_load_points] = ProjectLifecycleService.weight_for(old_priority)
        elsif old_status == "completed" && new_status != "completed"
          attrs[:completed_at] = nil
          attrs[:completed_load_points] = nil
        end

        task.update!(attrs)
        new_siblings.each_with_index do |item, idx|
          next if item.id == task.id && item.board_position == idx

          item.update_columns(board_position: idx) if item.board_position != idx
        end
      end
    end

    if old_status != new_status
      label = new_status.tr("_", " ").split.map(&:capitalize).join(" ")
      ActivityLogger.log(
        event_type: "task_status",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{actor.name} moved '#{task.title}' to #{label}"
      )
      NotificationService.notify_task_status_changed!(task: task, actor: actor, old_status: old_status, new_status: new_status)
    elsif old_position != board_position
      ActivityLogger.log(
        event_type: "task_reordered",
        entity_type: "task",
        entity_id: task.id,
        summary: "#{actor.name} reordered '#{task.title}' in #{new_status.tr('_', ' ').split.map(&:capitalize).join(' ')}"
      )
    end

    load_delta = if old_status != new_status
                   ProjectLifecycleService.compute_load_delta(
                     employee_id: task.assignee_id,
                     old_status: old_status,
                     old_priority: old_priority,
                     new_status: new_status,
                     new_priority: old_priority
                   )
                 end

    lifecycle = ProjectLifecycleService.sync_after_task_change!(project.reload, actor_name: actor.name)
    payload = TaskSerializer.render(TaskService.find_detailed!(task.id))
    payload[:load_delta] = load_delta if load_delta
    payload[:project_lifecycle] = lifecycle
    payload
  end
end
