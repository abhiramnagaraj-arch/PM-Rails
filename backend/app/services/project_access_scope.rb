module ProjectAccessScope
  module_function

  def visible_projects(user)
    return Project.all if user.super_admin?

    if user.employee_id.present?
      eid = user.employee_id.to_i
      Project.where(
        "projects.visibility = 'public' OR projects.owner_id = ? OR " \
        "EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = projects.id AND pm.employee_id = ?)",
        eid,
        eid
      )
    else
      Project.where(visibility: "public")
    end
  end

  def visible_project_ids(user)
    visible_projects(user).pluck(:id)
  end

  def visible_tasks(user)
    return Task.all if user.super_admin?

    Task.where(project_id: visible_projects(user).select(:id))
  end

  def can_view_project?(user, project)
    return false unless user && project
    return true if user.super_admin?
    return true if project.visibility == "public"
    return false if user.employee_id.nil?

    project.owner_id == user.employee_id || project.project_members.exists?(employee_id: user.employee_id)
  end

  def can_manage_project?(user, project)
    return false unless user && project
    return true if user.super_admin?

    project.owned_by?(user)
  end

  def can_participate_in_project?(user, project)
    return false unless user && project
    return true if user.super_admin?
    return false if user.employee_id.nil?

    project.owned_by?(user) || project.active_project_members.exists?(employee_id: user.employee_id)
  end
end
