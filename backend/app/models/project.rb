class Project < ApplicationRecord
  STATUSES = %w[active archived].freeze

  has_many :tasks, dependent: :destroy
  has_many :project_members, dependent: :destroy
  has_many :members, through: :project_members, source: :employee

  before_validation :normalize_fields

  validates :name, presence: true, length: { minimum: 2, maximum: 160 }
  validates :description, length: { maximum: 2000 }, allow_nil: true
  validates :vertical, inclusion: { in: Employee::VERTICALS }
  validates :status, inclusion: { in: STATUSES }

  private

  def normalize_fields
    self.name = name.strip if name.is_a?(String)
    if description.is_a?(String)
      trimmed = description.strip
      self.description = trimmed.empty? ? nil : trimmed
    end
    self.vertical = "product" if vertical.nil?
    self.status = "active" if status.nil?
  end
end
