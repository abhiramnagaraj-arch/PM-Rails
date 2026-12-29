class ActivityLog < ApplicationRecord
  before_validation :truncate_summary

  validates :event_type, presence: true, length: { maximum: 40 }
  validates :entity_type, presence: true, length: { maximum: 32 }
  validates :summary, presence: true, length: { maximum: 280 }

  private

  def truncate_summary
    self.summary = summary.to_s[0, 280] if summary.present?
  end
end
