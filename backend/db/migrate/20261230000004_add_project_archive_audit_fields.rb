class AddProjectArchiveAuditFields < ActiveRecord::Migration[8.1]
  def up
    add_column :projects, :archived_at, :timestamptz, null: true
    add_reference :projects, :archived_by_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
    add_column :projects, :archive_reason, :string, limit: 280, null: true
    add_index :projects, :archived_at

    # Backfill existing archived projects (if any)
    execute "UPDATE projects SET archived_at = updated_at WHERE status = 'archived' AND archived_at IS NULL"
  end

  def down
    remove_index :projects, :archived_at
    remove_column :projects, :archive_reason
    remove_reference :projects, :archived_by_user, foreign_key: { to_table: :users }
    remove_column :projects, :archived_at
  end
end
