module Api
  module V1
    class DashboardController < ApplicationController
      before_action :authenticate_user!

      def summary
        render json: DashboardService.summary
      end

      def activity
        limit = parse_query_int(:limit, default: 12, min: 1, max: 50)
        logs = ActivityLog.order(created_at: :desc, id: :desc).limit(limit)
        render json: logs.map { |log| ActivityLogSerializer.render(log) }
      end

      def search
        q = params[:q].to_s
        raise validation_error!("q", "must be at most 120 characters") if q.length > 120

        render json: DashboardService.search(q)
      end
    end
  end
end
