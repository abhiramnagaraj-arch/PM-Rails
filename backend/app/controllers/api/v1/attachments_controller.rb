module Api
  module V1
    class AttachmentsController < ApplicationController
      before_action :authenticate_user!

      def project_index
        render json: AttachmentService.list_for_project(project_id: parse_id_param!(:project_id), user: current_user)
      end

      def project_create
        render json: AttachmentService.upload_to_project!(
          project_id: parse_id_param!(:project_id),
          uploaded_file: params[:file],
          user: current_user
        ), status: :created
      end

      def task_index
        render json: AttachmentService.list_for_task(task_id: parse_id_param!(:task_id), user: current_user)
      end

      def task_create
        render json: AttachmentService.upload_to_task!(
          task_id: parse_id_param!(:task_id),
          uploaded_file: params[:file],
          user: current_user
        ), status: :created
      end

      def download
        attachment, bytes = AttachmentService.fetch_for_download!(
          attachment_id: parse_id_param!(:id),
          user: current_user
        )
        disposition = params[:preview].to_s == "1" ? "inline" : "attachment"
        response.set_header("X-Content-Type-Options", "nosniff")
        response.set_header("Cache-Control", "private, max-age=300")
        send_data bytes,
                  filename: attachment.original_filename,
                  type: attachment.content_type,
                  disposition: disposition
      end

      def destroy
        AttachmentService.delete!(attachment_id: parse_id_param!(:id), user: current_user)
        head :no_content
      end
    end
  end
end
