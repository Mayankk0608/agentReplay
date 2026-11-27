FROM ghcr.io/astral-sh/uv:0.13.9 AS uv
FROM python:3.12.14-slim-bookworm

ENV PATH="/app/.venv/bin:${PATH}" \
    PYTHONPATH="/app/src" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
WORKDIR /app

RUN --mount=type=bind,target=/source \
    --mount=type=bind,from=uv,source=/uv,target=/usr/local/bin/uv \
    --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi \
    && sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o "Acquire::https::CaInfo=${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}" update \
    && apt-get -o "Acquire::https::CaInfo=${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}" upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && UV_PROJECT_ENVIRONMENT=/app/.venv uv sync --project /source --locked \
      --no-dev --no-python-downloads --no-cache --link-mode copy \
    && cp -r /source/alembic.ini /source/migrations /source/src /app/ \
    && chmod -R a+rX alembic.ini migrations src

USER 10001:10001
EXPOSE 8000
CMD ["uvicorn", "agentreplay_api.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-proxy-headers", "--no-access-log"]
