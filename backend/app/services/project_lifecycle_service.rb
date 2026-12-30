module ProjectLifecycleService
  module_function

  def weight_for(priority)
    Task::PRIORITY_WEIGHTS.fetch(priority.to_s, 1)
  end

  def active_load_for(employee_id)
    return 0 if employee_id.nil?

    Task.where(assignee_id: employee_id).where.not(status: "completed").sum(
      Arel.sql("CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END")
    ).to_i
  end

  def compute_load_delta(employee_id:, old_status:, old_priority:, new_status:, new_priority:)
    return nil if employee_id.nil?

    old_active = old_status != "completed" ? weight_for(old_priority) : 0
    new_active = new_status != "completed" ? weight_for(new_priority) : 0
    diff = new_active - old_active
    return nil if diff == 0

    employee = Employee.find_by(id: employee_id)
    return nil unless employee

    after_points = active_load_for(employee_id)
    before_points = [after_points - diff, 0].max
    util, _health = EmployeeService.compute_workload_status(after_points, employee.capacity_limit)

    {
      employee_id: employee.id,
      employee_name: employee.name,
      released_points: diff < 0 ? -diff : 0,
      restored_points: diff > 0 ? diff : 0,
      before_points: before_points,
      after_points: after_points,
      new_utilization_percent: util
    }
  end

  # Strictly auto-completes a project when ALL tasks (total >= 1) are completed.
  # Auto-releases all active project_members while preserving their rows as alumni.
  def sync_after_task_change!(project, actor_name:)
    result = nil

    project.with_lock do
      total = project.tasks.count
      incomplete = project.tasks.where.not(status: "completed").count
      has_active_work = project.tasks.where(status: %w[in_progress review completed]).exists?

      if total >= 1 && incomplete == 0
        if project.delivery_status != "completed"
          now = Time.current
          active_links = project.project_members.active.to_a
          released_count = active_links.length
          freed_percent = active_links.sum(&:allocation_percent)

          project.update!(delivery_status: "completed", completed_at: now)
          project.project_members.active.update_all(released_at: now, release_reason: "project_completed")

          summary = if released_count > 0
                      "Completed project #{project.name} — released #{released_count} member#{released_count == 1 ? '' : 's'} (#{freed_percent}% freed)"
                    else
                      "Completed project #{project.name} (all #{total} tasks done)"
                    end
          ActivityLogger.log(
            event_type: "project_completed",
            entity_type: "project",
            entity_id: project.id,
            summary: summary
          )
          NotificationService.notify_project_lifecycle!(
            project: project,
            actor: nil,
            event_type: "project_completed",
            title: "Project completed",
            message: summary
          )

          result = {
            delivery_status: "completed",
            transition: "completed",
            released_count: released_count,
            freed_percent: freed_percent
          }
        end
      elsif project.delivery_status == "initiated" && has_active_work
        project.update!(delivery_status: "in_progress")
        ActivityLogger.log(
          event_type: "project_lifecycle",
          entity_type: "project",
          entity_id: project.id,
          summary: "#{actor_name} moved #{project.name} to In Progress"
        )
        result = {
          delivery_status: "in_progress",
          transition: "in_progress",
          released_count: 0,
          freed_percent: 0
        }
      end
    end

    result || { delivery_status: project.reload.delivery_status, transition: nil, released_count: 0, freed_percent: 0 }
  end

  def reopen!(project, actor:, reason:)
    unless ProjectAccessScope.can_manage_project?(actor, project)
      raise ApiErrors::ForbiddenError.new("Only the Project Owner or Super Admin can reopen a completed project.")
    end
    unless project.delivery_status == "completed"
      raise ApiErrors::BadRequestError.new("Only completed projects can be reopened.")
    end

    clean_reason = reason.to_s.strip
    clean_reason = "Reopened by #{actor.name}" if clean_reason.empty?

    project.with_lock do
      project.update!(
        delivery_status: "in_progress",
        completed_at: nil,
        reopen_count: project.reopen_count + 1,
        reopened_at: Time.current,
        reopened_reason: clean_reason[0, 280],
        reopened_by_user_id: actor.id
      )
    end

    ActivityLogger.log(
      event_type: "project_reopened",
      entity_type: "project",
      entity_id: project.id,
      summary: "#{actor.name} reopened #{project.name}: #{clean_reason}"
    )
    NotificationService.notify_project_lifecycle!(
      project: project,
      actor: actor,
      event_type: "project_reopened",
      title: "Project reopened",
      message: "#{actor.name} reopened #{project.name}: #{clean_reason}"
    )

    project.reload
  end

  def reallocate_alumni!(project, employee_ids: nil, actor_name:)
    scope = project.project_members.released
    scope = scope.where(employee_id: employee_ids) if employee_ids.present?

    links = scope.includes(:employee).to_a
    if links.empty?
      return { restored_count: 0, members: ProjectService.members_by_project(project_id: project.id).fetch(project.id, []) }
    end

    ProjectMember.where(id: links.map(&:id)).update_all(released_at: nil, release_reason: nil, assigned_at: Time.current)

    names = links.map { |l| l.employee&.name }.compact.first(3).join(", ")
    suffix = links.length > 3 ? " +#{links.length - 3} more" : ""
    ActivityLogger.log(
      event_type: "member_allocated",
      entity_type: "project",
      entity_id: project.id,
      summary: "#{actor_name} re-allocated #{links.length} alumni (#{names}#{suffix}) to #{project.name}"
    )

    {
      restored_count: links.length,
      members: ProjectService.members_by_project(project_id: project.id).fetch(project.id, [])
    }
  end
end
