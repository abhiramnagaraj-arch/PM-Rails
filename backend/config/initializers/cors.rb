Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allowed_origins = ENV
    .fetch("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173")
    .split(",")
    .map(&:strip)
    .reject(&:empty?)

  allow do
    origins(*allowed_origins)
    resource "*",
      headers: :any,
      methods: :any,
      credentials: true
  end
end
