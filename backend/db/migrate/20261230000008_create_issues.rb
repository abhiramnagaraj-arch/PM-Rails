class CreateIssues < ActiveRecord::Migration[8.1]
  def change
    create_table :issues do |t|
      t.references :project, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :task, null: true, foreign_key: { on_delete: :nullify }, index: true
      t.references :reporter_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :reporter_name, limit: 120, null: false
      t.references :assignee, null: true, foreign_key: { to_table: :employees, on_delete: :nullify }, index: true
      t.string :title, limit: 200, null: false
      t.text :description, null: true
      t.string :severity, limit: 20, null: false, default: "medium"
      t.string :status, limit: 20, null: false, default: "open"
      t.timestamptz :resolved_at, null: true
      t.timestamptz :closed_at, null: true
      t.integer :reopen_count, null: false, default: 0
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
      t.timestamptz :updated_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end

    add_index :issues, :severity
    add_index :issues, :status
    add_index :issues, :created_at
    add_check_constraint :issues,
      "severity IN ('critical', 'high', 'medium', 'low')",
      name: "issues_severity_check"
    add_check_constraint :issues,
      "status IN ('open', 'in_progress', 'resolved', 'closed')",
      name: "issues_status_check"

    create_table :issue_comments do |t|
      t.references :issue, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :author_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :author_name, limit: 120, null: false
      t.text :body, null: false
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end

    add_index :issue_comments, :created_at
  end
end
