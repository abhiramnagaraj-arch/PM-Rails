class Attachment < ApplicationRecord
  belongs_to :project, optional: true
  belongs_to :task, optional: true
  belongs_to :uploaded_by_user, class_name: "User", optional: true

  validates :original_filename, presence: true, length: { maximum: 255 }
  validates :content_type, presence: true, length: { maximum: 100 }
  validates :byte_size, numericality: { only_integer: true, greater_than: 0 }
  validates :storage_key, presence: true, uniqueness: true, length: { maximum: 255 }
  validates :checksum_sha256, presence: true, length: { is: 64 }
  validates :uploader_name, presence: true, length: { maximum: 120 }
  validate :exactly_one_parent

  def owning_project
    project || task&.project
  end

  def image?
    content_type.to_s.start_with?("image/")
  end

  private

  def exactly_one_parent
    if (project_id.present? && task_id.present?) || (project_id.nil? && task_id.nil?)
      errors.add(:base, "Attachment must belong to exactly one project or task.")
    end
  end
end
