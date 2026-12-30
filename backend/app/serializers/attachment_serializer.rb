module AttachmentSerializer
  module_function

  def render(attachment)
    {
      id: attachment.id,
      project_id: attachment.project_id,
      task_id: attachment.task_id,
      original_filename: attachment.original_filename,
      content_type: attachment.content_type,
      byte_size: attachment.byte_size,
      is_image: attachment.image?,
      uploaded_by_user_id: attachment.uploaded_by_user_id,
      uploader_name: attachment.uploader_name,
      download_url: "/api/v1/attachments/#{attachment.id}/download",
      preview_url: attachment.image? ? "/api/v1/attachments/#{attachment.id}/download?preview=1" : nil,
      created_at: attachment.created_at&.utc&.iso8601
    }
  end
end
