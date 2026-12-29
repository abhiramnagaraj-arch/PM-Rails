class CreatePulseSchema < ActiveRecord::Migration[8.1]
  def change
    create_table :employees do |t|
      t.string :name, limit: 120, null: false
      t.string :email, limit: 255, null: false
      t.string :role, limit: 120, null: false
      t.string :vertical, limit: 32, null: false, default: "product"
      t.integer :capacity_limit, null: false, default: 8
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :employees, :email, unique: true
    add_index :employees, :vertical
    add_check_constraint :employees,
      "vertical IN ('product', 'infrastructure', 'automation', 'cloud_native', 'leadership')",
      name: "employees_vertical_check"
    add_check_constraint :employees, "capacity_limit >= 1", name: "employees_capacity_limit_check"

    create_table :users do |t|
      t.string :email, limit: 255, null: false
      t.string :name, limit: 120, null: false
      t.string :password_digest, limit: 255, null: false
      t.string :role, limit: 20, null: false, default: "member"
      t.references :employee, foreign_key: { on_delete: :nullify }, null: true, index: { unique: true }
      t.boolean :is_active, null: false, default: true
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :users, :email, unique: true
    add_index :users, :role
    add_check_constraint :users,
      "role IN ('admin', 'ceo', 'pm', 'member')",
      name: "users_role_check"

    create_table :projects do |t|
      t.string :name, limit: 160, null: false
      t.text :description, null: true
      t.string :vertical, limit: 32, null: false, default: "product"
      t.string :status, limit: 20, null: false, default: "active"
      t.date :due_date, null: true
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
      t.timestamptz :updated_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :projects, :name
    add_index :projects, :vertical
    add_index :projects, :status
    add_check_constraint :projects,
      "vertical IN ('product', 'infrastructure', 'automation', 'cloud_native', 'leadership')",
      name: "projects_vertical_check"
    add_check_constraint :projects,
      "status IN ('active', 'archived')",
      name: "projects_status_check"

    create_table :project_members do |t|
      t.references :project, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :employee, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.integer :allocation_percent, null: false, default: 50
      t.timestamptz :assigned_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :project_members, %i[project_id employee_id], unique: true
    add_check_constraint :project_members,
      "allocation_percent >= 5 AND allocation_percent <= 100",
      name: "project_members_allocation_percent_check"

    create_table :tasks do |t|
      t.references :project, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :assignee, null: true, foreign_key: { to_table: :employees, on_delete: :nullify }, index: true
      t.string :title, limit: 200, null: false
      t.text :description, null: true
      t.string :status, limit: 20, null: false, default: "todo"
      t.string :priority, limit: 20, null: false, default: "medium"
      t.date :due_date, null: true
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
      t.timestamptz :updated_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :tasks, :status
    add_index :tasks, :priority
    add_index :tasks, :created_at
    add_check_constraint :tasks,
      "status IN ('todo', 'in_progress', 'completed')",
      name: "tasks_status_check"
    add_check_constraint :tasks,
      "priority IN ('low', 'medium', 'high')",
      name: "tasks_priority_check"

    create_table :task_collaborators do |t|
      t.references :task, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :employee, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.timestamptz :added_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :task_collaborators, %i[task_id employee_id], unique: true

    create_table :task_comments do |t|
      t.references :task, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.references :author_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }, index: true
      t.string :author_name, limit: 120, null: false
      t.text :body, null: false
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :task_comments, :created_at

    create_table :activity_logs do |t|
      t.string :event_type, limit: 40, null: false
      t.string :entity_type, limit: 32, null: false
      t.integer :entity_id, null: true
      t.string :summary, limit: 280, null: false
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end
    add_index :activity_logs, :event_type
    add_index :activity_logs, :created_at
  end
end
