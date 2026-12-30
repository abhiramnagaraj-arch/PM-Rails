class CreateAttachments < ActiveRecord::Migration[8.1]
  def change
    create_table :attachments do |t|
      t.references :project, null: true, foreign_key: { on_delete: :cascade }, index: true
      t.references :task, null: true, foreign_key: { on_delete: :cascade }, index: true
      t.string :original_filename, limit: 255, null: false
      t.string :content_type, limit: 100, null: false
      t.bigint :byte_size, null: false
      t.string :storage_key, limit: 255, null: false
      t.string :checksum_sha256, limit: 64, null: false
      t.references :uploaded_by_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :uploader_name, limit: 120, null: false
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end

    add_index :attachments, :storage_key, unique: true
    add_check_constraint :attachments,
      "(project_id IS NOT NULL) <> (task_id IS NOT NULL)",
      name: "attachments_single_owner_check"
    add_check_constraint :attachments,
      "byte_size > 0",
      name: "attachments_byte_size_check"
  end
end
