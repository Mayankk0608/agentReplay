#!/bin/bash
set -euo pipefail

cd /app/api
python -m agentreplay_api.render_migrate
unset RENDER_MIGRATION_DATABASE_URL RENDER_IDENTITY_DATABASE_PASSWORD
export OIDC_ISSUER="${AGENTREPLAY_IDENTITY_ORIGIN:?}/realms/agentreplay"

uvicorn agentreplay_api.main:create_app --factory --host 127.0.0.1 \
    --port 8000 --no-proxy-headers --no-access-log &
api_pid=$!
service_pids=("$api_pid")

stop_services() {
    trap - EXIT INT TERM
    kill "${service_pids[@]}" 2>/dev/null || true
    wait "${service_pids[@]}" 2>/dev/null || true
}
trap stop_services EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

deadline=$((SECONDS + 120))
until ( : <>/dev/tcp/127.0.0.1/8000 ) 2>/dev/null; do
    if ! kill -0 "$api_pid" || (( SECONDS >= deadline )); then
        echo "The Render API did not open its loopback port." >&2
        exit 1
    fi
    sleep 1
done

(
    unset AGENTREPLAY_SECRET PGHOST PGDATABASE PGUSER PGPASSWORD PGSSLMODE DATABASE_URL
    export AGENTREPLAY_API_ORIGIN=http://127.0.0.1:8000
    cd /app/web
    exec node server.js
) &
service_pids+=("$!")
wait -n "${service_pids[@]}"
