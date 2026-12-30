module Api
  module V1
    class DashboardController < ApplicationController
      before_action :authenticate_user!

      def summary
        render json: DashboardService.summary(current_user: current_user)
      end

      def activity
        limit = parse_query_int(:limit, default: 25, min: 1, max: 50)
        render json: DashboardService.activity(current_user: current_user, limit: limit)
      end

      def search
        q = params[:q].to_s
        raise validation_error!("q", "must be at most 120 characters") if q.length > 120

        render json: DashboardService.search(q, current_user: current_user)
      end
    end
  end
end
