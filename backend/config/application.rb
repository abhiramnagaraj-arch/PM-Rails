require_relative "boot"

require "rails"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"

Bundler.require(*Rails.groups)

module Backend
  class Application < Rails::Application
    config.load_defaults 8.1
    config.api_only = true
    config.time_zone = "UTC"
    config.active_record.default_timezone = :utc

    config.autoload_paths << Rails.root.join("app/errors")
    config.autoload_paths << Rails.root.join("app/services")
    config.autoload_paths << Rails.root.join("app/serializers")

    config.eager_load_paths << Rails.root.join("app/errors")
    config.eager_load_paths << Rails.root.join("app/services")
    config.eager_load_paths << Rails.root.join("app/serializers")

    config.hosts.clear

    config.secret_key_base = ENV.fetch(
      "SECRET_KEY_BASE",
      "avancerpi-rails-dev-secret-key-base-change-me-in-production-0123456789abcdef"
    )
  end
end
