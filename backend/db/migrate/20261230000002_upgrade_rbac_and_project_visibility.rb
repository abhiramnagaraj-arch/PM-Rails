class UpgradeRbacAndProjectVisibility < ActiveRecord::Migration[8.1]
  def up
    # 1. Upgrade users.role to 3-tier hierarchy: super_admin > admin > member
    remove_check_constraint :users, name: "users_role_check"

    execute "UPDATE users SET role = 'super_admin' WHERE role = 'admin'"
    execute "UPDATE users SET role = 'admin' WHERE role IN ('ceo', 'pm')"

    add_check_constraint :users,
      "role IN ('super_admin', 'admin', 'member')",
      name: "users_role_check"

    # 2. Add Project Owner and Public/Private visibility to projects
    add_reference :projects, :owner, null: true, foreign_key: { to_table: :employees, on_delete: :nullify }, index: true
    add_column :projects, :visibility, :string, limit: 20, null: false, default: "public"
    add_index :projects, :visibility
    add_check_constraint :projects,
      "visibility IN ('public', 'private')",
      name: "projects_visibility_check"

    # Backfill existing projects' owner to Sharadhi VK (PM) if seeded, else first employee
    execute <<~SQL
      UPDATE projects
      SET owner_id = COALESCE(
        (SELECT id FROM employees WHERE name = 'Sharadhi VK' LIMIT 1),
        (SELECT id FROM employees ORDER BY id ASC LIMIT 1)
      )
      WHERE owner_id IS NULL
    SQL
  end

  def down
    remove_check_constraint :projects, name: "projects_visibility_check"
    remove_index :projects, :visibility
    remove_column :projects, :visibility
    remove_reference :projects, :owner, foreign_key: { to_table: :employees }

    remove_check_constraint :users, name: "users_role_check"
    execute "UPDATE users SET role = 'pm' WHERE role = 'admin'"
    execute "UPDATE users SET role = 'admin' WHERE role = 'super_admin'"
    add_check_constraint :users,
      "role IN ('admin', 'ceo', 'pm', 'member')",
      name: "users_role_check"
  end
end
