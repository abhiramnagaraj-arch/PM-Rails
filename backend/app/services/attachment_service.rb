require "digest"

module AttachmentService
  module_function

  def list_for_project(project_id:, user:)
    project = Project.find_by(id: project_id)
    unless project && ProjectAccessScope.can_view_project?(user, project)
      raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
    end

    Attachment.where(project_id: project.id).order(created_at: :desc, id: :desc).map do |att|
      AttachmentSerializer.render(att)
    end
  end

  def list_for_task(task_id:, user:)
    task = Task.includes(:project).find_by(id: task_id)
    unless task && ProjectAccessScope.can_view_project?(user, task.project)
      raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.")
    end

    Attachment.where(task_id: task.id).order(created_at: :desc, id: :desc).map do |att|
      AttachmentSerializer.render(att)
    end
  end

  def can_upload_to_project?(user, project)
    ProjectAccessScope.can_participate_in_project?(user, project)
  end

  def upload_to_project!(project_id:, uploaded_file:, user:)
    project = Project.find_by(id: project_id)
    unless project && ProjectAccessScope.can_view_project?(user, project)
      raise ApiErrors::NotFoundError.new("Project with id #{project_id} was not found.")
    end
    raise ApiErrors::ConflictError.new("Cannot upload files to an archived project. Restore it first.") if project.archived?
    unless can_upload_to_project?(user, project)
      raise ApiErrors::ForbiddenError.new("Only the Project Owner, project members, or Super Admin can upload files.")
    end

    persist_upload!(uploaded_file: uploaded_file, user: user, prefix: "projects/#{project.id}", project_id: project.id, task_id: nil, entity_type: "project", entity_id: project.id, label: project.name)
  end

  def upload_to_task!(task_id:, uploaded_file:, user:)
    task = Task.includes(:project, :task_collaborators).find_by(id: task_id)
    unless task && ProjectAccessScope.can_view_project?(user, task.project)
      raise ApiErrors::NotFoundError.new("Task with id #{task_id} was not found.")
    end
    raise ApiErrors::ConflictError.new("Cannot upload files to a task in an archived project.") if task.project.archived?

    is_task_actor = user.employee_id.present? &&
                    (task.assignee_id == user.employee_id || task.task_collaborators.any? { |c| c.employee_id == user.employee_id })
    unless can_upload_to_project?(user, task.project) || is_task_actor
      raise ApiErrors::ForbiddenError.new("You do not have permission to upload files to this task.")
    end

    persist_upload!(uploaded_file: uploaded_file, user: user, prefix: "tasks/#{task.id}", project_id: nil, task_id: task.id, entity_type: "task", entity_id: task.id, label: task.title)
  end

  def persist_upload!(uploaded_file:, user:, prefix:, project_id:, task_id:, entity_type:, entity_id:, label:)
    storage_key = nil
    attachment = nil

    unless uploaded_file && uploaded_file.respond_to?(:read)
      raise ApiErrors::ValidationError.new("file: is required", details: [{ field: "file", message: "is required" }])
    end

    raw_bytes = uploaded_file.read.to_s.b
    original_name = uploaded_file.respond_to?(:original_filename) ? uploaded_file.original_filename : "upload"
    meta = AttachmentValidator.validate!(raw_bytes: raw_bytes, original_filename: original_name)
    checksum = Digest::SHA256.hexdigest(raw_bytes)
    storage_key = StorageService.write(bytes: raw_bytes, prefix: prefix, extension: meta[:extension])

    attachment = Attachment.create!(
      project_id: project_id,
      task_id: task_id,
      original_filename: meta[:original_filename],
      content_type: meta[:content_type],
      byte_size: meta[:byte_size],
      storage_key: storage_key,
      checksum_sha256: checksum,
      uploaded_by_user_id: user.id,
      uploader_name: user.name
    )

    ActivityLogger.log(
      event_type: "attachment_added",
      entity_type: entity_type,
      entity_id: entity_id,
      summary: "#{user.name} uploaded '#{attachment.original_filename}' to #{label}"
    )

    AttachmentSerializer.render(attachment)
  rescue StandardError
    StorageService.delete(storage_key) if storage_key && !attachment&.persisted?
    raise
  end

  def fetch_for_download!(attachment_id:, user:)
    attachment = Attachment.includes(:project, task: :project).find_by(id: attachment_id)
    project = attachment&.owning_project
    unless attachment && project && ProjectAccessScope.can_view_project?(user, project)
      raise ApiErrors::NotFoundError.new("Attachment not found.")
    end

    bytes = StorageService.read(attachment.storage_key)
    [attachment, bytes]
  end

  def delete!(attachment_id:, user:)
    attachment = Attachment.includes(:project, task: :project).find_by(id: attachment_id)
    project = attachment&.owning_project
    unless attachment && project && ProjectAccessScope.can_view_project?(user, project)
      raise ApiErrors::NotFoundError.new("Attachment not found.")
    end
    raise ApiErrors::ConflictError.new("Cannot delete attachments in an archived project.") if project.archived?

    can_delete = ProjectAccessScope.can_manage_project?(user, project) ||
                 attachment.uploaded_by_user_id == user.id
    unless can_delete
      raise ApiErrors::ForbiddenError.new("Only the uploader, Project Owner, or Super Admin can delete this attachment.")
    end

    key = attachment.storage_key
    attachment.destroy!
    StorageService.delete(key)
  end
end
