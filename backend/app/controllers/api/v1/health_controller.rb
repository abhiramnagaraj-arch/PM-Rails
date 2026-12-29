module Api
  module V1
    class HealthController < ApplicationController
      def show
        ActiveRecord::Base.connection.execute("SELECT 1")
        render json: { status: "ok", database: "connected" }
      rescue StandardError => e
        render json: {
          error: { code: "BAD_REQUEST", message: "Database healthcheck failed: #{e.message}" }
        }, status: :service_unavailable
      end
    end
  end
end
