module Api
  module V1
    class NotificationsController < ApplicationController
      before_action :authenticate_user!

      def index
        unread_only = params[:unread].to_s == "true"
        limit = parse_query_int(:limit, default: 30, min: 1, max: 100)
        render json: {
          unread_count: NotificationService.unread_count_for(user: current_user),
          notifications: NotificationService.list_for(user: current_user, unread_only: unread_only, limit: limit)
        }
      end

      def unread_count
        render json: { unread_count: NotificationService.unread_count_for(user: current_user) }
      end

      def mark_read
        render json: NotificationService.mark_read!(
          user: current_user,
          notification_id: parse_id_param!(:id)
        )
      end

      def mark_all_read
        render json: NotificationService.mark_all_read!(user: current_user)
      end
    end
  end
end
