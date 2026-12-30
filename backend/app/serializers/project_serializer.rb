module ProjectSerializer
  module_function

  def render(project, counts:, members:, health:, current_user: nil)
    {
      id: project.id,
      name: project.name,
      description: project.description,
      vertical: project.vertical,
      status: project.status,
      visibility: project.visibility,
      owner_id: project.owner_id,
      owner_name: project.owner&.name,
      owner_role: project.owner&.role,
      can_manage_project: current_user ? ProjectAccessScope.can_manage_project?(current_user, project) : false,
      health: health,
      due_date: project.due_date&.iso8601,
      created_at: project.created_at&.utc&.iso8601,
      updated_at: project.updated_at&.utc&.iso8601,
      counts: counts,
      members: members
    }
  end

  def render_detail(project, counts:, members:, health:, tasks:, current_user: nil)
    render(project, counts: counts, members: members, health: health, current_user: current_user).merge(
      tasks: tasks
    )
  end
end
