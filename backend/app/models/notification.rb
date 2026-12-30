class Notification < ApplicationRecord
  belongs_to :recipient_user, class_name: "User"
  belongs_to :actor_user, class_name: "User", optional: true

  scope :unread, -> { where(read_at: nil) }
  scope :recent_first, -> { order(created_at: :desc, id: :desc) }

  before_validation :truncate_fields

  validates :event_type, presence: true, length: { maximum: 40 }
  validates :entity_type, presence: true, length: { maximum: 32 }
  validates :title, presence: true, length: { maximum: 160 }
  validates :message, presence: true, length: { maximum: 280 }

  def read?
    read_at.present?
  end

  private

  def truncate_fields
    self.title = title.to_s[0, 160] if title.present?
    self.message = message.to_s[0, 280] if message.present?
  end
end
