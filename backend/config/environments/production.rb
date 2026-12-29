require "active_support/core_ext/integer/time"

Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.public_file_server.enabled = false

  # Behind Nginx reverse proxy over HTTP on internal Docker network
  config.assume_ssl = false
  config.force_ssl = false
  config.hosts.clear

  config.log_tags = [:request_id]
  config.logger = ActiveSupport::Logger.new($stdout)
    .tap { |logger| logger.formatter = ::Logger::Formatter.new }
    .then { |logger| ActiveSupport::TaggedLogging.new(logger) }

  config.log_level = ENV.fetch("RAILS_LOG_LEVEL", "info").to_sym
  config.active_support.report_deprecations = false
  config.active_record.dump_schema_after_migration = false
end
