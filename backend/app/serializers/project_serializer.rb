module ProjectSerializer
  module_function

  def render(project, counts:, members:, health:, current_user: nil, released_members: nil)
    can_manage_proj = current_user ? ProjectAccessScope.can_manage_project?(current_user, project) : false
    can_participate_proj = current_user ? ProjectAccessScope.can_participate_in_project?(current_user, project) : false
    payload = {
      id: project.id,
      name: project.name,
      description: project.description,
      vertical: project.vertical,
      status: project.status,
      delivery_status: project.delivery_status,
      visibility: project.visibility,
      is_archived: project.archived?,
      archived_at: project.archived_at&.utc&.iso8601,
      archived_by_user_id: project.archived_by_user_id,
      archived_by_name: project.archived_by_user&.name,
      archive_reason: project.archive_reason,
      owner_id: project.owner_id,
      owner_name: project.owner&.name,
      owner_role: project.owner&.role,
      can_manage_project: can_manage_proj,
      can_participate: can_participate_proj,
      can_reopen_project: can_manage_proj && project.completed? && !project.archived?,
      can_archive_project: can_manage_proj,
      completed_at: project.completed_at&.utc&.iso8601,
      reopen_count: project.reopen_count,
      reopened_at: project.reopened_at&.utc&.iso8601,
      reopened_reason: project.reopened_reason,
      health: health,
      due_date: project.due_date&.iso8601,
      created_at: project.created_at&.utc&.iso8601,
      updated_at: project.updated_at&.utc&.iso8601,
      counts: counts,
      members: members
    }
    payload[:released_members] = released_members unless released_members.nil?
    payload
  end

  def render_detail(project, counts:, members:, health:, tasks:, current_user: nil, released_members: [])
    render(
      project,
      counts: counts,
      members: members,
      health: health,
      current_user: current_user,
      released_members: released_members
    ).merge(tasks: tasks)
  end
end
