class Task < ApplicationRecord
  STATUSES = %w[todo in_progress review completed].freeze
  PRIORITIES = %w[low medium high].freeze
  TASK_TYPES = %w[standard enhancement escalation].freeze
  PRIORITY_WEIGHTS = { "high" => 3, "medium" => 2, "low" => 1 }.freeze

  belongs_to :project
  belongs_to :assignee, class_name: "Employee", optional: true
  has_many :task_collaborators, dependent: :destroy
  has_many :collaborators, through: :task_collaborators, source: :employee
  has_many :task_comments, dependent: :destroy

  before_validation :normalize_fields

  validates :title, presence: true, length: { minimum: 2, maximum: 200 }
  validates :description, length: { maximum: 3000 }, allow_nil: true
  validates :status, inclusion: { in: STATUSES }
  validates :priority, inclusion: { in: PRIORITIES }
  validates :task_type, inclusion: { in: TASK_TYPES }
  validates :board_position, numericality: { only_integer: true, greater_than_or_equal_to: 0 }

  def priority_weight
    PRIORITY_WEIGHTS.fetch(priority, 1)
  end

  private

  def normalize_fields
    self.title = title.strip if title.is_a?(String)
    if description.is_a?(String)
      trimmed = description.strip
      self.description = trimmed.empty? ? nil : trimmed
    end
    self.status = "todo" if status.nil?
    self.priority = "medium" if priority.nil?
    self.task_type = "standard" if task_type.nil?
  end
end
