module EmployeeSerializer
  module_function

  def render(employee, active_task_count: 0, completed_task_count: 0, active_load_points: 0,
             project_count: 0, allocated_percent: 0, workload_status: "available")
    {
      id: employee.id,
      name: employee.name,
      email: employee.email,
      role: employee.role,
      vertical: employee.vertical,
      capacity_limit: employee.capacity_limit,
      created_at: employee.created_at&.utc&.iso8601,
      active_task_count: active_task_count,
      completed_task_count: completed_task_count,
      active_load_points: active_load_points,
      project_count: project_count,
      allocated_percent: allocated_percent,
      workload_status: workload_status
    }
  end
end
