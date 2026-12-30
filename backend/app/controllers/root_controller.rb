class RootController < ApplicationController
  def index
    render json: {
      name: "avancerPI Pulse API",
      version: "3.0.0",
      docs: "https://github.com/abhiramnagaraj-arch/PM-Rails#readme",
      api_base: "/api/v1"
    }
  end
end