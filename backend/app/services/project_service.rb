module ProjectService
  module_function

  def compute_health(status, total, overdue, member_count)
    return "empty" if total == 0
    return "at_risk" if status == "active" && (overdue > 0 || member_count == 0)

    "on_track"
  end

  def build_counts(total, todo, in_progress, completed, overdue = 0)
    completion_rate = total > 0 ? ((completed.to_f / total) * 100).round : 0
    {
      total: total,
      todo: todo,
      in_progress: in_progress,
      completed: completed,
      completion_rate: completion_rate,
      overdue: overdue
    }
  end

  def find!(project_id)
    Project.find_by(id: project_id) ||
      raise(ApiErrors::NotFoundError.new("Project with id #{project_id} was not found."))
  end

  def list_with_counts(status: nil, vertical: nil)
    scope = Project.left_joins(:tasks)
    scope = scope.where(status: status) if status.present?
    scope = scope.where(vertical: vertical) if vertical.present?

    rows = scope
      .select(
        "projects.*",
        "COUNT(tasks.id) AS total_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'todo' THEN 1 ELSE 0 END), 0) AS todo_count",
        "COALESCE(SUM(CASE WHEN tasks.status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress_count",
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
        proj.read_attribute(:completed_count).to_i
      ]
    end
  end

  def members_by_project(project_id: nil)
    scope = ProjectMember.joins(:employee).order("employees.name ASC")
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
      Arel.sql("COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)")
    ).first

    {
      total: row[0].to_i,
      todo: row[1].to_i,
      in_progress: row[2].to_i,
      completed: row[3].to_i
    }
  end

  def serialize_project(project, total, todo, in_progress, completed, overdue, members)
    ProjectSerializer.render(
      project,
      counts: build_counts(total, todo, in_progress, completed, overdue),
      members: members,
      health: compute_health(project.status, total, overdue, members.length)
    )
  end

  def list(status: nil, vertical: nil)
    rows = list_with_counts(status: status, vertical: vertical)
    member_map = members_by_project
    overdue_map = overdue_by_project

    rows.map do |project, total, todo, in_progress, completed|
      serialize_project(
        project,
        total,
        todo,
        in_progress,
        completed,
        overdue_map.fetch(project.id, 0),
        member_map.fetch(project.id, [])
      )
    end
  end

  def detail(project_id)
    project = find!(project_id)
    counts = counts_for_project(project.id)
    members = members_by_project(project_id: project.id).fetch(project.id, [])
    overdue = overdue_by_project(project_id: project.id).fetch(project.id, 0)
    tasks = TaskService.query_tasks(project_id: project.id, sort_by: "priority", order: "desc")

    ProjectSerializer.render_detail(
      project,
      counts: build_counts(counts[:total], counts[:todo], counts[:in_progress], counts[:completed], overdue),
      members: members,
      health: compute_health(project.status, counts[:total], overdue, members.length),
      tasks: tasks.map { |t| TaskSerializer.render(t) }
    )
  end

  def create(attrs)
    project = Project.create!(attrs)
    ActivityLogger.log(
      event_type: "project_created",
      entity_type: "project",
      entity_id: project.id,
      summary: "Created project #{project.name}"
    )
    serialize_project(project, 0, 0, 0, 0, 0, [])
  end

  def update(project_id, attrs)
    project = find!(project_id)
    project.update!(attrs)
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

    serialize_project(
      project,
      counts[:total],
      counts[:todo],
      counts[:in_progress],
      counts[:completed],
      overdue,
      members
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

  def add_member(project_id, employee_id, allocation_percent)
    project = find!(project_id)
    employee = EmployeeService.find!(employee_id)

    if ProjectMember.exists?(project_id: project.id, employee_id: employee.id)
      raise ApiErrors::ConflictError.new("#{employee.name} is already allocated to #{project.name}.")
    end

    link = ProjectMember.create!(
      project_id: project.id,
      employee_id: employee.id,
      allocation_percent: allocation_percent
    )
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
