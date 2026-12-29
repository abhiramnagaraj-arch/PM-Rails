class Employee < ApplicationRecord
  VERTICALS = %w[product infrastructure automation cloud_native leadership].freeze
  EMAIL_REGEX = /\A[^@\s]+@[^@\s]+\.[^@\s]+\z/

  has_one :user, dependent: :nullify
  has_many :project_members, dependent: :destroy
  has_many :projects, through: :project_members
  has_many :assigned_tasks, class_name: "Task", foreign_key: :assignee_id, dependent: :nullify
  has_many :task_collaborators, dependent: :destroy
  has_many :collaborating_tasks, through: :task_collaborators, source: :task

  before_validation :normalize_fields

  validates :name, presence: true, length: { minimum: 2, maximum: 120 }
  validates :email, presence: true, length: { maximum: 255 },
                    format: { with: EMAIL_REGEX, message: "must be a valid email address" },
                    uniqueness: { case_sensitive: false }
  validates :role, presence: true, length: { minimum: 2, maximum: 120 }
  validates :vertical, inclusion: { in: VERTICALS }
  validates :capacity_limit, numericality: { only_integer: true, greater_than_or_equal_to: 1, less_than_or_equal_to: 50 }

  private

  def normalize_fields
    self.name = name.strip if name.is_a?(String)
    self.role = role.strip if role.is_a?(String)
    self.email = email.strip.downcase if email.is_a?(String)
    self.vertical = "product" if vertical.nil?
  end
end
