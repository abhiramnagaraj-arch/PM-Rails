FROM ruby:3.3-slim

ENV RAILS_ENV=production \
    BUNDLE_PATH=/usr/local/bundle \
    BUNDLE_WITHOUT="" \
    LANG=C.UTF-8 \
    PORT=8000

WORKDIR /app

RUN apt-get -o Acquire::ForceIPv4=true -o Acquire::Retries=5 update && \
    apt-get -o Acquire::ForceIPv4=true -o Acquire::Retries=5 install -y --no-install-recommends \
      gcc \
      make \
      libc6-dev \
      libpq-dev \
      libyaml-dev \
      pkg-config && \
    rm -rf /var/lib/apt/lists/*

COPY Gemfile ./
RUN bundle install --jobs 4 --retry 3

COPY . .

RUN mkdir -p /app/tmp/pids /app/log && \
    sed -i 's/\r$//' /app/entrypoint.sh && \
    chmod +x /app/entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
