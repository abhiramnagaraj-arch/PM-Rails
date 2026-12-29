class TaskCollaborator < ApplicationRecord
  belongs_to :task
  belongs_to :employee

  validates :employee_id, uniqueness: { scope: :task_id }
end
