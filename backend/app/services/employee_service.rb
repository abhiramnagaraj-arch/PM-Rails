module EmployeeService
  module_function

  def compute_workload_status(active_load_points, capacity_limit)
    utilization = capacity_limit.to_i > 0 ? ((active_load_points.to_f / capacity_limit) * 100).round : 0
    health =
      if utilization > 100
        "overloaded"
      elsif utilization >= 60
        "balanced"
      else
        "available"
      end
    [utilization, health]
  end

  def workload_rows
    rows = Employee
      .left_joins(:assigned_tasks)
      .select(
        "employees.*",
        "COALESCE(SUM(CASE WHEN tasks.status = 'todo' THEN 1 ELSE 0 END), 0) AS todo_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count",
        "COALESCE(SUM(CASE WHEN tasks.status != 'completed' THEN " \
          "CASE WHEN tasks.priority = 'high' THEN 3 " \
               "WHEN tasks.priority = 'medium' THEN 2 " \
               "WHEN tasks.priority = 'low' THEN 1 ELSE 0 END " \
          "ELSE 0 END), 0) AS active_load_points"
      )
      .group("employees.id")
      .order("employees.name ASC")

    rows.map do |emp|
      [
        emp,
        emp.read_attribute(:todo_count).to_i,
        emp.read_attribute(:in_progress_count).to_i,
        emp.read_attribute(:completed_count).to_i,
        emp.read_attribute(:active_load_points).to_i
      ]
    end
  end

  def allocation_map
    ProjectMember.active
      .group(:employee_id)
      .pluck(:employee_id, Arel.sql("COUNT(id)"), Arel.sql("COALESCE(SUM(allocation_percent), 0)"))
      .each_with_object({}) do |(emp_id, cnt, pct), memo|
        memo[emp_id.to_i] = [cnt.to_i, pct.to_i]
      end
  end

  def serialize_with_stats(emp, todo, in_progress, completed, active_load, alloc_map)
    _util, status = compute_workload_status(active_load, emp.capacity_limit)
    proj_count, alloc_pct = alloc_map.fetch(emp.id, [0, 0])
    EmployeeSerializer.render(
      emp,
      active_task_count: todo + in_progress,
      completed_task_count: completed,
      active_load_points: active_load,
      project_count: proj_count,
      allocated_percent: alloc_pct,
      workload_status: status
    )
  end

  def list(current_user: nil)
    alloc_map = allocation_map
    workload_rows.map do |emp, todo, in_progress, completed, active_load|
      serialize_with_stats(emp, todo, in_progress, completed, active_load, alloc_map)
    end
  end

  def find!(employee_id)
    Employee.find_by(id: employee_id) ||
      raise(ApiErrors::NotFoundError.new("Employee with id #{employee_id} was not found."))
  end

  def find_serialized!(employee_id)
    alloc_map = allocation_map
    row = workload_rows.find { |emp, *| emp.id == employee_id.to_i }
    raise ApiErrors::NotFoundError.new("Employee with id #{employee_id} was not found.") unless row

    serialize_with_stats(*row, alloc_map)
  end

  def create(attrs)
    email = attrs[:email].to_s.strip.downcase
    if Employee.where("LOWER(email) = ?", email).exists?
      raise ApiErrors::ConflictError.new("An employee with email '#{email}' already exists.")
    end

    employee = nil
    ActiveRecord::Base.transaction do
      employee = Employee.create!(attrs.merge(email: email))
      unless User.where("LOWER(email) = ?", employee.email.downcase).exists?
        User.create!(
          email: employee.email.downcase,
          name: employee.name,
          password: "Welcome@2026",
          role: "member",
          employee_id: employee.id,
          is_active: true
        )
      end
    end

    EmployeeSerializer.render(employee)
  end

  def update(employee_id, attrs, current_user: nil)
    employee = find!(employee_id)
    if attrs.key?(:email) && attrs[:email]
      normalized = attrs[:email].to_s.strip.downcase
      if Employee.where("LOWER(email) = ?", normalized).where.not(id: employee.id).exists?
        raise ApiErrors::ConflictError.new("An employee with email '#{normalized}' already exists.")
      end
      attrs = attrs.merge(email: normalized)
    end
    employee.update!(attrs)
    find_serialized!(employee.id)
  end

  def delete(employee_id)
    employee = find!(employee_id)
    employee.destroy!
  end

  def profile(employee_id, current_user: nil)
    emp_out = find_serialized!(employee_id)

    visible_proj_ids = current_user ? ProjectAccessScope.visible_project_ids(current_user) : nil

    alloc_scope = ProjectMember.active.joins(:project).where(employee_id: employee_id)
    alloc_scope = alloc_scope.where(project_id: visible_proj_ids) if visible_proj_ids

    allocations = alloc_scope
      .order("projects.name ASC")
      .pluck("projects.id", "projects.name", "projects.vertical", "projects.status", "project_members.allocation_percent")
      .map do |proj_id, proj_name, vertical, status, alloc_pct|
        {
          project_id: proj_id,
          project_name: proj_name,
          vertical: vertical,
          status: status,
          allocation_percent: alloc_pct
        }
      end

    tasks = TaskService.query_tasks(assignee_id: employee_id.to_s, sort_by: "priority", order: "desc", current_user: current_user)
    total_tasks = tasks.length
    completed_tasks = tasks.count { |t| t.status == "completed" }
    efficiency = total_tasks > 0 ? ((completed_tasks.to_f / total_tasks) * 100).round : 0

    active_tasks = tasks.reject { |t| t.status == "completed" }

    {
      employee: emp_out,
      allocations: allocations,
      tasks: tasks.map { |t| TaskSerializer.render(t) },
      efficiency_percent: efficiency,
      high_active_count: active_tasks.count { |t| t.priority == "high" },
      medium_active_count: active_tasks.count { |t| t.priority == "medium" },
      low_active_count: active_tasks.count { |t| t.priority == "low" }
    }
  end
end
