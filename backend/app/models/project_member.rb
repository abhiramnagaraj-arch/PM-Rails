class ProjectMember < ApplicationRecord
  belongs_to :project
  belongs_to :employee

  validates :allocation_percent, numericality: { only_integer: true, greater_than_or_equal_to: 5, less_than_or_equal_to: 100 }
  validates :employee_id, uniqueness: { scope: :project_id }
end
