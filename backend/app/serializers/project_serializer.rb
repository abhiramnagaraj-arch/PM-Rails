module ProjectSerializer
  module_function

  def render(project, counts:, members:, health:)
    {
      id: project.id,
      name: project.name,
      description: project.description,
      vertical: project.vertical,
      status: project.status,
      health: health,
      due_date: project.due_date&.iso8601,
      created_at: project.created_at&.utc&.iso8601,
      updated_at: project.updated_at&.utc&.iso8601,
      counts: counts,
      members: members
    }
  end

  def render_detail(project, counts:, members:, health:, tasks:)
    render(project, counts: counts, members: members, health: health).merge(
      tasks: tasks
    )
  end
end
