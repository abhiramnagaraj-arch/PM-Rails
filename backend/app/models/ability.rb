class Ability
  include CanCan::Ability

  def initialize(user)
    return unless user && user.is_active

    # 1. Super Admin — system account (not a person), full override over everything
    if user.super_admin?
      can :manage, :all
      return
    end

    emp_id = user.employee_id

    # 2. Project visibility (shared by both admin and member)
    can :read, Project, visibility: "public"
    if emp_id.present?
      can :read, Project, owner_id: emp_id
      can :read, Project, project_members: { employee_id: emp_id }

      # Project Owner permissions (any user explicitly assigned as owner)
      can %i[update manage_members reopen archive restore], Project, owner_id: emp_id
      can :destroy, Project, owner_id: emp_id if user.admin?
    end

    # 3. Admin — CEO & Project Managers
    if user.admin?
      can :read, User
      # Admins can manage member accounts ONLY (never super_admin or other admins)
      can %i[update_status reset_password], User, role: "member"

      can :create, Project
      can :manage, Employee
    end

    # 4. Tasks & Comments inside visible / owned / participated projects
    can :read, Task do |task|
      ProjectAccessScope.can_view_project?(user, task.project)
    end

    can :create, Task do |task|
      ProjectAccessScope.can_participate_in_project?(user, task.project)
    end

    can :manage_full, Task do |task|
      ProjectAccessScope.can_manage_project?(user, task.project)
    end

    can :update_status, Task do |task|
      next true if ProjectAccessScope.can_manage_project?(user, task.project)
      next false if emp_id.nil?

      task.assignee_id == emp_id ||
        task.task_collaborators.any? { |c| c.employee_id == emp_id }
    end

    can :create, TaskComment do |comment|
      task = comment.task
      next false unless task

      ProjectAccessScope.can_participate_in_project?(user, task.project) ||
        (emp_id.present? && (task.assignee_id == emp_id || task.task_collaborators.any? { |c| c.employee_id == emp_id }))
    end

    can :destroy, TaskComment do |comment|
      comment.author_user_id == user.id ||
        (comment.task && ProjectAccessScope.can_manage_project?(user, comment.task.project))
    end
  end
end
