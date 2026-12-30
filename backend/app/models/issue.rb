class Issue < ApplicationRecord
  SEVERITIES = %w[critical high medium low].freeze
  STATUSES = %w[open in_progress resolved closed].freeze

  belongs_to :project
  belongs_to :task, optional: true
  belongs_to :reporter_user, class_name: "User", optional: true
  belongs_to :assignee, class_name: "Employee", optional: true
  has_many :issue_comments, dependent: :destroy

  before_validation :normalize_fields

  validates :title, presence: true, length: { minimum: 2, maximum: 200 }
  validates :description, length: { maximum: 3000 }, allow_nil: true
  validates :reporter_name, presence: true, length: { maximum: 120 }
  validates :severity, inclusion: { in: SEVERITIES }
  validates :status, inclusion: { in: STATUSES }
  validate :task_belongs_to_same_project

  def closed_or_resolved?
    %w[resolved closed].include?(status)
  end

  private

  def normalize_fields
    self.title = title.strip if title.is_a?(String)
    if description.is_a?(String)
      trimmed = description.strip
      self.description = trimmed.empty? ? nil : trimmed
    end
    self.severity = "medium" if severity.nil?
    self.status = "open" if status.nil?
  end

  def task_belongs_to_same_project
    return if task_id.nil? || project_id.nil?

    if task && task.project_id != project_id
      errors.add(:task_id, "must belong to the same project")
    end
  end
end
