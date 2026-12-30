class User < ApplicationRecord
  ROLES = %w[super_admin admin member].freeze
  MANAGE_ROLES = %w[super_admin admin].freeze
  EMAIL_REGEX = /\A[^@\s]+@[^@\s]+\.[^@\s]+\z/

  has_secure_password

  belongs_to :employee, optional: true
  has_many :task_comments, foreign_key: :author_user_id, dependent: :nullify
  has_many :notifications, foreign_key: :recipient_user_id, dependent: :destroy

  before_validation :normalize_fields

  validates :email, presence: true, length: { maximum: 255 },
                    format: { with: EMAIL_REGEX, message: "must be a valid email address" },
                    uniqueness: { case_sensitive: false }
  validates :name, presence: true, length: { minimum: 1, maximum: 120 }
  validates :role, inclusion: { in: ROLES }
  validates :employee_id, uniqueness: true, allow_nil: true

  def is_super_admin
    role == "super_admin"
  end
  alias_method :super_admin?, :is_super_admin

  def is_admin
    role == "admin"
  end
  alias_method :admin?, :is_admin

  def can_manage
    MANAGE_ROLES.include?(role)
  end
  alias_method :can_manage?, :can_manage

  private

  def normalize_fields
    self.email = email.strip.downcase if email.is_a?(String)
    self.name = name.strip if name.is_a?(String)
    self.role = "member" if role.nil?
  end
end
