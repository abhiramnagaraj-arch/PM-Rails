class AddProjectLifecycleAndTaskRelease < ActiveRecord::Migration[8.1]
  def up
    # 1. Project delivery lifecycle columns
    add_column :projects, :delivery_status, :string, limit: 20, null: false, default: "initiated"
    add_column :projects, :completed_at, :timestamptz, null: true
    add_column :projects, :reopen_count, :integer, null: false, default: 0
    add_column :projects, :reopened_at, :timestamptz, null: true
    add_column :projects, :reopened_reason, :string, limit: 280, null: true
    add_reference :projects, :reopened_by_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
    add_index :projects, :delivery_status
    add_check_constraint :projects,
      "delivery_status IN ('initiated', 'in_progress', 'completed')",
      name: "projects_delivery_status_check"

    # 2. Soft-release tracking on project_members (frees bandwidth while keeping alumni history)
    add_column :project_members, :released_at, :timestamptz, null: true
    add_column :project_members, :release_reason, :string, limit: 40, null: true
    add_index :project_members, :released_at

    # 3. Task type (standard / enhancement / escalation) and completion load snapshot
    add_column :tasks, :task_type, :string, limit: 20, null: false, default: "standard"
    add_column :tasks, :completed_at, :timestamptz, null: true
    add_column :tasks, :completed_load_points, :integer, null: true
    add_index :tasks, :task_type
    add_check_constraint :tasks,
      "task_type IN ('standard', 'enhancement', 'escalation')",
      name: "tasks_task_type_check"

    # Backfill completed task timestamps & load point snapshots
    execute <<~SQL
      UPDATE tasks
      SET completed_at = updated_at,
          completed_load_points = CASE priority
            WHEN 'high' THEN 3
            WHEN 'medium' THEN 2
            WHEN 'low' THEN 1
            ELSE 1
          END
      WHERE status = 'completed' AND completed_at IS NULL
    SQL

    # Backfill project delivery_status from existing tasks
    execute <<~SQL
      UPDATE projects p
      SET delivery_status = 'completed', completed_at = NOW()
      WHERE EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.status != 'completed')
    SQL

    execute <<~SQL
      UPDATE projects p
      SET delivery_status = 'in_progress'
      WHERE delivery_status = 'initiated'
        AND EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.status IN ('in_progress', 'completed'))
    SQL

    # Soft-release members of any already-completed projects
    execute <<~SQL
      UPDATE project_members pm
      SET released_at = NOW(), release_reason = 'project_completed'
      FROM projects p
      WHERE pm.project_id = p.id AND p.delivery_status = 'completed' AND pm.released_at IS NULL
    SQL
  end

  def down
    remove_check_constraint :tasks, name: "tasks_task_type_check"
    remove_index :tasks, :task_type
    remove_column :tasks, :completed_load_points
    remove_column :tasks, :completed_at
    remove_column :tasks, :task_type

    remove_index :project_members, :released_at
    remove_column :project_members, :release_reason
    remove_column :project_members, :released_at

    remove_check_constraint :projects, name: "projects_delivery_status_check"
    remove_index :projects, :delivery_status
    remove_reference :projects, :reopened_by_user, foreign_key: { to_table: :users }
    remove_column :projects, :reopened_reason
    remove_column :projects, :reopened_at
    remove_column :projects, :reopen_count
    remove_column :projects, :completed_at
    remove_column :projects, :delivery_status
  end
end
