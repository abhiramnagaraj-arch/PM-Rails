class IssueComment < ApplicationRecord
  belongs_to :issue
  belongs_to :author_user, class_name: "User", optional: true

  before_validation :normalize_fields

  validates :author_name, presence: true, length: { maximum: 120 }
  validates :body, presence: true, length: { minimum: 1, maximum: 2000 }

  private

  def normalize_fields
    self.author_name = author_name.strip if author_name.is_a?(String)
    self.body = body.strip if body.is_a?(String)
  end
end
