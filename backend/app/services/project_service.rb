module ProjectService
  module_function

  def compute_health(status, total, overdue, member_count)
    return "empty" if total == 0
    return "at_risk" if status == "active" && (overdue > 0 || member_count == 0)

    "on_track"
  end

  def build_counts(total, todo, in_progress, completed, overdue = 0, review = 0)
    completion_rate = total > 0 ? ((completed.to_f / total) * 100).round : 0
    {
      total: total,
      todo: todo,
      in_progress: in_progress,
      review: review,
      completed: completed,
      completion_rate: completion_rate,
      overdue: overdue
    }
  end

  def find!(project_id)
    Project.includes(:owner, :archived_by_user).find_by(id: project_id) ||
      raise(ApiErrors::NotFoundError.new("Project with id #{project_id} was not found."))
  end

  def list_with_counts(status: nil, vertical: nil, archived: nil, current_user: nil)
    scope = current_user ? ProjectAccessScope.visible_projects(current_user) : Project.all
    scope = scope.includes(:owner, :archived_by_user).left_joins(:tasks)

    if status == "archived" || archived.to_s == "true"
      scope = scope.archived_only
    elsif archived.to_s == "all"
      # return both active and archived
    elsif status == "active" || archived.blank? || archived.to_s == "false"
      scope = scope.not_archived
    end

    scope = scope.where(vertical: vertical) if vertical.present?

    rows = scope
      .select(
        "projects.*",
        "COUNT(tasks.id) AS total_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'todo' THEN 1 ELSE 0 END), 0) AS todo_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'review' THEN 1 ELSE 0 END), 0) AS review_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count"
      )
      .group("projects.id")
      .order("projects.created_at DESC, projects.id DESC")

    rows.map do |proj|
      [
        proj,
        proj.read_attribute(:total_count).to_i,
        proj.read_attribute(:todo_count).to_i,
        proj.read_attribute(:in_progress_count).to_i,
        proj.read_attribute(:completed_count).to_i,
        proj.read_attribute(:review_count).to_i
      ]
    end
  end

  def members_by_project(project_id: nil)
    scope = ProjectMember.active.joins(:employee).order("employees.name ASC")
    scope = scope.where(project_id: project_id) if project_id

    rows = scope.pluck(
      "project_members.project_id",
      "employees.id",
      "employees.name",
      "employees.role",
      "employees.vertical",
      "project_members.allocation_percent"
    )

    rows.each_with_object({}) do |(proj_id, emp_id, name, role, vertical, alloc), memo|
      (memo[proj_id.to_i] ||= []) << {
        id: emp_id.to_i,
        name: name,
        role: role,
        vertical: vertical,
        allocation_percent: alloc.to_i
      }
    end
  end

  def alumni_by_project(project_id:)
    ProjectMember.released
      .joins(:employee)
      .where(project_id: project_id)
      .order("employees.name ASC")
      .pluck(
        "employees.id",
        "employees.name",
        "employees.role",
        "employees.vertical",
        "project_members.allocation_percent",
        "project_members.released_at",
        "project_members.release_reason"
      )
      .map do |emp_id, name, role, vertical, alloc, released_at, reason|
        {
          id: emp_id.to_i,
          name: name,
          role: role,
          vertical: vertical,
          allocation_percent: alloc.to_i,
          released_at: released_at&.utc&.iso8601,
          release_reason: reason
        }
      end
  end

  def overdue_by_project(project_id: nil)
    scope = Task.where.not(status: "completed").where.not(due_date: nil).where("due_date < ?", Date.today)
    scope = scope.where(project_id: project_id) if project_id
    scope.group(:project_id).count.transform_keys(&:to_i).transform_values(&:to_i)
  end

  def counts_for_project(project_id)
    row = Task.where(project_id: project_id).pluck(
      Arel.sql("COUNT(id)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'review' THEN 1 ELSE 0 END), 0)"),
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)")
    ).first

    {
      total: row[0].to_i,
      todo: row[1].to_i,
      in_progress: row[2].to_i,
      review: row[3].to_i,
      completed: row[4].to_i
    }
  end

  def serialize_project(project, total, todo, in_progress, completed, overdue, members, current_user: nil, review: 0)
    ProjectSerializer.render(
      project,
      counts: build_counts(total, todo, in_progress, completed, overdue, review),
      members: members,
      health: compute_health(project.status, total, overdue, members.length),
      current_user: current_user
    )
  end

  def list(status: nil, vertical: nil, archived: nil, current_user: nil)
    rows = list_with_counts(status: status, vertical: vertical, archived: archived, current_user: current_user)
    member_map = members_by_project
    overdue_map = overdue_by_project

    rows.map do |project, total, todo, in_progress, completed, review|
      serialize_project(
        project,
        total,
        todo,
        in_progress,
        completed,
        overdue_map.fetch(project.id, 0),
        member_map.fetch(project.id, []),
        current_user: current_user,
        review: review
      )
    end
  end

  def detail(project_id, current_user: nil)
    project = find!(project_id)
    if current_user && !ProjectAccessScope.can_view_project?(current_user, project)
      raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
    end

    counts = counts_for_project(project.id)
    members = members_by_project(project_id: project.id).fetch(project.id, [])
    released = alumni_by_project(project_id: project.id)
    overdue = overdue_by_project(project_id: project.id).fetch(project.id, 0)
    tasks = TaskService.query_tasks(project_id: project.id, sort_by: "board_position", order: "asc", current_user: current_user)

    ProjectSerializer.render_detail(
      project,
      counts: build_counts(counts[:total], counts[:todo], counts[:in_progress], counts[:completed], overdue, counts[:review]),
      members: members,
      health: compute_health(project.status, counts[:total], overdue, members.length),
      tasks: tasks.map { |t| TaskSerializer.render(t) },
      current_user: current_user,
      released_members: released
    )
  end

  def create(attrs, member_ids: [], current_user: nil)
    if attrs[:owner_id] && !Employee.exists?(id: attrs[:owner_id])
      raise ApiErrors::NotFoundError.new("Employee with id #{attrs[:owner_id]} was not found.")
    end

    project = nil
    ActiveRecord::Base.transaction do
      project = Project.create!(attrs)
      initial_ids = member_ids.dup
      initial_ids.each do |emp_id|
        next unless Employee.exists?(id: emp_id)

        ProjectMember.find_or_create_by!(project_id: project.id, employee_id: emp_id) do |pm|
          pm.allocation_percent = 50
        end
      end
    end

    project = Project.includes(:owner).find(project.id)
    members = members_by_project(project_id: project.id).fetch(project.id, [])
    ActivityLogger.log(
      event_type: "project_created",
      entity_type: "project",
      entity_id: project.id,
      summary: "Created #{project.visibility} project #{project.name}"
    )
    serialize_project(project, 0, 0, 0, 0, 0, members, current_user: current_user)
  end

  def update(project_id, attrs, current_user: nil)
    project = find!(project_id)
    if attrs.key?(:owner_id) && attrs[:owner_id] && !Employee.exists?(id: attrs[:owner_id])
      raise ApiErrors::NotFoundError.new("Employee with id #{attrs[:owner_id]} was not found.")
    end

    project.update!(attrs)
    project.reload
    counts = counts_for_project(project.id)
    members = members_by_project(project_id: project.id).fetch(project.id, [])
    overdue = overdue_by_project(project_id: project.id).fetch(project.id, 0)

    if attrs.key?(:status)
      ActivityLogger.log(
        event_type: "project_status",
        entity_type: "project",
        entity_id: project.id,
        summary: "Marked #{project.name} as #{project.status}"
      )
    end
    if attrs.key?(:visibility)
      ActivityLogger.log(
        event_type: "project_visibility",
        entity_type: "project",
        entity_id: project.id,
        summary: "Changed #{project.name} visibility to #{project.visibility}"
      )
    end

    serialize_project(
      project,
      counts[:total],
      counts[:todo],
      counts[:in_progress],
      counts[:completed],
      overdue,
      members,
      current_user: current_user
    )
  end

  def delete(project_id)
    project = find!(project_id)
    name = project.name
    project.destroy!
    ActivityLogger.log(
      event_type: "project_deleted",
      entity_type: "project",
      entity_id: project_id.to_i,
      summary: "Deleted project #{name}"
    )
  end

  def archive!(project, actor:, reason: nil)
    raise ApiErrors::ConflictError.new("Project is already archived.") if project.archived?

    clean_reason = reason.to_s.strip
    clean_reason = nil if clean_reason.empty?
    now = Time.current

    project.with_lock do
      project.update!(
        status: "archived",
        archived_at: now,
        archived_by_user_id: actor.id,
        archive_reason: clean_reason&.[](0, 280)
      )
      project.project_members.active.update_all(released_at: now, release_reason: "project_archived")
    end

    summary = "#{actor.name} archived project #{project.name}"
    summary += ": #{clean_reason}" if clean_reason
    ActivityLogger.log(event_type: "project_archived", entity_type: "project", entity_id: project.id, summary: summary)
    project.reload
  end

  def restore!(project, actor:)
    raise ApiErrors::BadRequestError.new("Project is not archived.") unless project.archived?

    project.with_lock do
      project.update!(
        status: "active",
        archived_at: nil,
        archived_by_user_id: nil,
        archive_reason: nil
      )
    end

    ActivityLogger.log(
      event_type: "project_restored",
      entity_type: "project",
      entity_id: project.id,
      summary: "#{actor.name} restored project #{project.name} (#{project.delivery_status.tr('_', ' ')})"
    )
    project.reload
  end

  def add_member(project_id, employee_id, allocation_percent)
    project = find!(project_id)
    raise ApiErrors::ConflictError.new("Cannot modify allocations on an archived project. Restore it first.") if project.archived?
    employee = EmployeeService.find!(employee_id)

    existing = ProjectMember.find_by(project_id: project.id, employee_id: employee.id)
    if existing&.active?
      raise ApiErrors::ConflictError.new("#{employee.name} is already allocated to #{project.name}.")
    end

    if existing
      existing.update!(allocation_percent: allocation_percent, released_at: nil, release_reason: nil, assigned_at: Time.current)
      link = existing
    else
      link = ProjectMember.create!(
        project_id: project.id,
        employee_id: employee.id,
        allocation_percent: allocation_percent
      )
    end
    ActivityLogger.log(
      event_type: "member_allocated",
      entity_type: "project",
      entity_id: project.id,
      summary: "Allocated #{employee.name} (#{allocation_percent}%) to #{project.name}"
    )
    {
      id: employee.id,
      name: employee.name,
      role: employee.role,
      vertical: employee.vertical,
      allocation_percent: link.allocation_percent
    }
  end

  def update_member(project_id, employee_id, allocation_percent)
    project = find!(project_id)
    raise ApiErrors::ConflictError.new("Cannot modify allocations on an archived project. Restore it first.") if project.archived?
    link = ProjectMember.find_by(project_id: project_id, employee_id: employee_id)
    raise ApiErrors::NotFoundError.new("Project allocation not found.") unless link

    link.update!(allocation_percent: allocation_percent)
    employee = link.employee
    {
      id: employee.id,
      name: employee.name,
      role: employee.role,
      vertical: employee.vertical,
      allocation_percent: link.allocation_percent
    }
  end

  def remove_member(project_id, employee_id)
    project = find!(project_id)
    raise ApiErrors::ConflictError.new("Cannot modify allocations on an archived project. Restore it first.") if project.archived?
    link = ProjectMember.find_by(project_id: project_id, employee_id: employee_id)
    raise ApiErrors::NotFoundError.new("Project allocation not found.") unless link

    project = link.project
    employee = link.employee
    link.destroy!

    if project && employee
      ActivityLogger.log(
        event_type: "member_removed",
        entity_type: "project",
        entity_id: project.id,
        summary: "Removed #{employee.name} from #{project.name}"
      )
    end
  end
end
