FROM node:24.22.3-bookworm-slim AS web

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG AGENTREPLAY_SITE_URL
RUN --mount=type=bind,source=apps/web,target=/source \
    --mount=type=secret,id=build_ca \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
    && cp -r /source/app /source/next.config.ts /source/tsconfig.json \
      /source/package.json /source/package-lock.json /app/ \
    && npm ci --no-audit --no-fund --cache /tmp/npm-cache \
    && AGENTREPLAY_SITE_URL="${AGENTREPLAY_SITE_URL:-http://localhost:3000}" npm run build

FROM ghcr.io/astral-sh/uv:0.13.9 AS uv
FROM python:3.12.14-slim-bookworm

ENV PATH="/app/api/.venv/bin:${PATH}" \
    PYTHONPATH="/app/api/src" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app/api

RUN --mount=type=bind,source=apps/api,target=/source \
    --mount=type=bind,from=uv,source=/uv,target=/usr/local/bin/uv \
    --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi \
    && sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o "Acquire::https::CaInfo=${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}" update \
    && apt-get -o "Acquire::https::CaInfo=${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}" upgrade -y --no-install-recommends \
    && apt-get -o "Acquire::https::CaInfo=${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}" install -y --no-install-recommends libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && UV_PROJECT_ENVIRONMENT=/app/api/.venv uv sync --project /source --locked \
      --no-dev --no-python-downloads --no-cache --link-mode copy \
    && cp -r /source/alembic.ini /source/migrations /source/src /app/api/ \
    && chmod -R a+rX alembic.ini migrations src

COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY --chown=10001:10001 --from=web /app/.next/standalone/ /app/web/
COPY --chown=10001:10001 --from=web /app/.next/static/ /app/web/.next/static/
COPY infrastructure/render/start.sh /app/start-render

USER 10001:10001
EXPOSE 3000
CMD ["/bin/bash", "/app/start-render"]
