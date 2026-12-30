class CreateNotifications < ActiveRecord::Migration[8.1]
  def change
    create_table :notifications do |t|
      t.references :recipient_user, null: false, foreign_key: { to_table: :users, on_delete: :cascade }, index: true
      t.references :actor_user, null: true, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :event_type, limit: 40, null: false
      t.string :entity_type, limit: 32, null: false
      t.integer :entity_id, null: true
      t.string :title, limit: 160, null: false
      t.string :message, limit: 280, null: false
      t.string :link_path, limit: 255, null: true
      t.timestamptz :read_at, null: true
      t.timestamptz :created_at, null: false, default: -> { "CURRENT_TIMESTAMP" }
    end

    add_index :notifications, %i[recipient_user_id read_at created_at], name: "idx_notifications_recipient_read_created"
  end
end
