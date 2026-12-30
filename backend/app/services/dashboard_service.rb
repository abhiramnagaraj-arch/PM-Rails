module DashboardService
  CORE_VERTICALS = %w[product infrastructure automation cloud_native].freeze

  module_function

  def summary(current_user: nil)
    projects_with_counts = ProjectService.list_with_counts(current_user: current_user)
    workload_rows = EmployeeService.workload_rows

    task_scope = current_user ? ProjectAccessScope.visible_tasks(current_user) : Task.all
    counts_row = task_scope.pluck(
      Arel.sql("COUNT(id)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status IN ('in_progress', 'review') THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'review' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN assignee_id IS NULL THEN 1 ELSE 0 END), 0)")
    ).first

    total_tasks = counts_row[0].to_i
    pending_tasks = counts_row[1].to_i
    in_progress_tasks = counts_row[2].to_i
    review_tasks = counts_row[3].to_i
    completed_tasks = counts_row[4].to_i
    unassigned_count = counts_row[5].to_i
    completion_rate = total_tasks > 0 ? ((completed_tasks.to_f / total_tasks) * 100).round : 0

    kpis = {
      total_projects: projects_with_counts.length,
      active_projects: projects_with_counts.count { |p, *| p.status == "active" },
      total_employees: workload_rows.length,
      total_tasks: total_tasks,
      completed_tasks: completed_tasks,
      pending_tasks: pending_tasks,
      in_progress_tasks: in_progress_tasks,
      review_tasks: review_tasks,
      unassigned_tasks: unassigned_count,
      completion_rate: completion_rate
    }

    buckets = CORE_VERTICALS.each_with_object({}) do |v, memo|
      memo[v] = {
        vertical: v,
        member_count: 0,
        project_count: 0,
        todo_count: 0,
        in_progress_count: 0,
        completed_count: 0,
        total_count: 0,
        lead_name: nil
      }
    end

    projects_with_counts.each do |proj, total, todo, in_progress, completed, review|
      bucket = buckets[proj.vertical]
      next unless bucket

      bucket[:project_count] += 1
      bucket[:total_count] += total
      bucket[:todo_count] += todo
      bucket[:in_progress_count] += in_progress + review.to_i
      bucket[:completed_count] += completed
    end

    employee_workload = workload_rows.map do |emp, todo, in_progress, completed, active_load|
      bucket = buckets[emp.vertical]
      if bucket
        bucket[:member_count] += 1
        bucket[:lead_name] = emp.name if bucket[:lead_name].nil? && emp.role.downcase.include?("lead")
      end

      utilization, health = EmployeeService.compute_workload_status(active_load, emp.capacity_limit)
      {
        employee_id: emp.id,
        name: emp.name,
        role: emp.role,
        vertical: emp.vertical,
        capacity_limit: emp.capacity_limit,
        todo_count: todo,
        in_progress_count: in_progress,
        completed_count: completed,
        total_count: todo + in_progress + completed,
        active_load_points: active_load,
        utilization_percent: utilization,
        health_status: health
      }
    end.sort_by { |item| [-item[:utilization_percent], -item[:active_load_points]] }

    vertical_stats = buckets.values.map do |data|
      rate = data[:total_count] > 0 ? ((data[:completed_count].to_f / data[:total_count]) * 100).round : 0
      data.merge(completion_rate: rate)
    end

    high_priority_todo = TaskService.query_tasks(
      status: "todo",
      priority: "high",
      sort_by: "due_date",
      order: "asc",
      limit: 5,
      current_user: current_user
    )
    unassigned_tasks = TaskService.query_tasks(
      assignee_id: "unassigned",
      sort_by: "priority",
      order: "desc",
      limit: 5,
      current_user: current_user
    )
    empty_projects = projects_with_counts
      .select { |_proj, total, *| total == 0 }
      .map { |proj, *| { id: proj.id, name: proj.name, vertical: proj.vertical, status: proj.status } }

    {
      kpis: kpis,
      vertical_stats: vertical_stats,
      employee_workload: employee_workload,
      needs_attention: {
        high_priority_todo: high_priority_todo.map { |t| TaskSerializer.render(t) },
        unassigned_tasks: unassigned_tasks.map { |t| TaskSerializer.render(t) },
        empty_projects: empty_projects
      }
    }
  end

  def activity(current_user:, limit: 12)
    logs = ActivityLog.order(created_at: :desc, id: :desc).limit(limit * 3).to_a
    return logs.first(limit).map { |l| ActivityLogSerializer.render(l) } if current_user.super_admin?

    visible_proj_ids = ProjectAccessScope.visible_project_ids(current_user).to_set
    task_ids = logs.select { |l| l.entity_type == "task" && l.entity_id }.map(&:entity_id)
    visible_task_ids = Task.where(id: task_ids, project_id: visible_proj_ids.to_a).pluck(:id).to_set

    filtered = logs.select do |log|
      case log.entity_type
      when "project"
        log.entity_id.nil? || visible_proj_ids.include?(log.entity_id)
      when "task"
        log.entity_id.nil? || visible_task_ids.include?(log.entity_id)
      when "user"
        current_user.can_manage
      else
        true
      end
    end

    filtered.first(limit).map { |l| ActivityLogSerializer.render(l) }
  end

  def search(query, current_user: nil)
    cleaned = query.to_s.strip
    return { query: "", projects: [], tasks: [], employees: [] } if cleaned.empty?

    pattern = "%#{ActiveRecord::Base.sanitize_sql_like(cleaned)}%"

    proj_scope = current_user ? ProjectAccessScope.visible_projects(current_user) : Project.all
    projects = proj_scope
      .where("name ILIKE ? OR description ILIKE ?", pattern, pattern)
      .order(updated_at: :desc, id: :desc)
      .limit(5)

    tasks = TaskService.query_tasks(q: cleaned, sort_by: "priority", order: "desc", limit: 6, current_user: current_user)

    employees = Employee
      .where("name ILIKE ? OR email ILIKE ? OR role ILIKE ?", pattern, pattern, pattern)
      .order(name: :asc)
      .limit(6)

    {
      query: cleaned,
      projects: projects.map do |p|
        {
          id: p.id,
          label: p.name,
          subtitle: p.vertical.tr("_", " ").split.map(&:capitalize).join(" "),
          type: "project",
          project_id: nil,
          status: p.status,
          priority: nil,
          vertical: p.vertical
        }
      end,
      tasks: tasks.map do |t|
        {
          id: t.id,
          label: t.title,
          subtitle: t.project&.name || "Task",
          type: "task",
          project_id: t.project_id,
          status: t.status,
          priority: t.priority,
          vertical: t.project&.vertical
        }
      end,
      employees: employees.map do |e|
        {
          id: e.id,
          label: e.name,
          subtitle: e.role,
          type: "employee",
          project_id: nil,
          status: nil,
          priority: nil,
          vertical: e.vertical
        }
      end
    }
  end
end
