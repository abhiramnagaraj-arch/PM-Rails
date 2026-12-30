class RootController < ApplicationController
  def index
    render json: {
      name: "avancerPI Pulse API",
      version: "3.0.0",
      docs: "/docs"
    }
  end
end
