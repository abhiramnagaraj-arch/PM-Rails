threads_count = ENV.fetch("RAILS_MAX_THREADS", 5).to_i
threads threads_count, threads_count

port = ENV.fetch("PORT", 8000).to_i
bind "tcp://0.0.0.0:#{port}"

environment ENV.fetch("RAILS_ENV", "production")

plugin :tmp_restart

pidfile ENV.fetch("PIDFILE", "tmp/pids/server.pid")
