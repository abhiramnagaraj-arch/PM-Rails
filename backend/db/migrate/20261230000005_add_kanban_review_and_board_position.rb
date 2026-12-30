class AddKanbanReviewAndBoardPosition < ActiveRecord::Migration[8.1]
  def up
    # 1. Expand tasks.status CHECK to include 'review' (4 Kanban columns)
    remove_check_constraint :tasks, name: "tasks_status_check"
    add_check_constraint :tasks,
      "status IN ('todo', 'in_progress', 'review', 'completed')",
      name: "tasks_status_check"

    # 2. Add persisted board_position column and composite index
    add_column :tasks, :board_position, :integer, null: false, default: 0
    add_index :tasks, %i[project_id status board_position], name: "idx_tasks_project_status_position"

    # 3. Backfill deterministic 0..N-1 positions per (project_id, status) ordered by priority DESC
    execute <<~SQL
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY project_id, status
                 ORDER BY
                   CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END DESC,
                   created_at DESC,
                   id DESC
               ) - 1 AS pos
        FROM tasks
      )
      UPDATE tasks
      SET board_position = ranked.pos
      FROM ranked
      WHERE tasks.id = ranked.id
    SQL
  end

  def down
    execute "UPDATE tasks SET status = 'in_progress' WHERE status = 'review'"
    remove_index :tasks, name: "idx_tasks_project_status_position"
    remove_column :tasks, :board_position
    remove_check_constraint :tasks, name: "tasks_status_check"
    add_check_constraint :tasks,
      "status IN ('todo', 'in_progress', 'completed')",
      name: "tasks_status_check"
  end
end
