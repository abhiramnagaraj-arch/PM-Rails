class Project < ApplicationRecord
  STATUSES = %w[active archived].freeze
  VISIBILITIES = %w[public private].freeze
  DELIVERY_STATUSES = %w[initiated in_progress completed].freeze

  belongs_to :owner, class_name: "Employee", optional: true
  belongs_to :reopened_by_user, class_name: "User", optional: true
  belongs_to :archived_by_user, class_name: "User", optional: true
  has_many :tasks, dependent: :destroy
  has_many :project_members, dependent: :destroy
  has_many :active_project_members, -> { where(released_at: nil) }, class_name: "ProjectMember"
  has_many :released_project_members, -> { where.not(released_at: nil) }, class_name: "ProjectMember"
  has_many :members, through: :active_project_members, source: :employee

  scope :not_archived, -> { where(archived_at: nil) }
  scope :archived_only, -> { where.not(archived_at: nil) }

  before_validation :normalize_fields

  validates :name, presence: true, length: { minimum: 2, maximum: 160 }
  validates :description, length: { maximum: 2000 }, allow_nil: true
  validates :vertical, inclusion: { in: Employee::VERTICALS }
  validates :status, inclusion: { in: STATUSES }
  validates :visibility, inclusion: { in: VISIBILITIES }
  validates :delivery_status, inclusion: { in: DELIVERY_STATUSES }

  def archived?
    archived_at.present? || status == "archived"
  end

  def completed?
    delivery_status == "completed"
  end

  def public_project?
    visibility == "public"
  end

  def private_project?
    visibility == "private"
  end

  def owned_by?(user)
    user&.employee_id.present? && owner_id == user.employee_id
  end

  def has_member?(user)
    return false unless user&.employee_id.present?

    project_members.exists?(employee_id: user.employee_id)
  end

  private

  def normalize_fields
    self.name = name.strip if name.is_a?(String)
    if description.is_a?(String)
      trimmed = description.strip
      self.description = trimmed.empty? ? nil : trimmed
    end
    self.vertical = "product" if vertical.nil?
    self.status = "active" if status.nil?
    self.visibility = "public" if visibility.nil?
    self.delivery_status = "initiated" if delivery_status.nil?
  end
end
