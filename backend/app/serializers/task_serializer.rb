module TaskSerializer
  module_function

  def render(task)
    collaborators = task.task_collaborators.filter_map do |link|
      emp = link.employee
      next unless emp

      {
        id: emp.id,
        name: emp.name,
        role: emp.role,
        vertical: emp.vertical
      }
    end.sort_by { |c| c[:name].downcase }

    {
      id: task.id,
      project_id: task.project_id,
      project_name: task.project&.name || "Unknown project",
      project_vertical: task.project&.vertical || "product",
      assignee_id: task.assignee_id,
      assignee_name: task.assignee&.name,
      assignee_role: task.assignee&.role,
      assignee_vertical: task.assignee&.vertical,
      collaborators: collaborators,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      task_type: task.task_type,
      board_position: task.board_position,
      completed_at: task.completed_at&.utc&.iso8601,
      completed_load_points: task.completed_load_points,
      due_date: task.due_date&.iso8601,
      created_at: task.created_at&.utc&.iso8601,
      updated_at: task.updated_at&.utc&.iso8601
    }
  end
end
