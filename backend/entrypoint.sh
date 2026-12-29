#!/usr/bin/env bash
set -euo pipefail

mkdir -p /app/tmp/pids /app/log
rm -f /app/tmp/pids/server.pid

echo "Preparing PostgreSQL database..."
bundle exec rails db:prepare

if [ "${SEED_ON_START:-true}" = "true" ]; then
  echo "Running idempotent database seed..."
  bundle exec rails db:seed
fi

echo "Starting Rails Puma server on 0.0.0.0:${PORT:-8000}..."
exec bundle exec puma -C config/puma.rb
