#!/bin/bash
set -euo pipefail

: "${MAILPIT_UI_PASSWORD:?MAILPIT_UI_PASSWORD is required}"
(
    unset KC_DB_PASSWORD KC_BOOTSTRAP_ADMIN_PASSWORD
    export MP_SMTP_BIND_ADDR=127.0.0.1:1025 MP_UI_BIND_ADDR=127.0.0.1:8025 MP_WEBROOT=/mailpit
    exec /bin/sh /opt/keycloak/bin/start-mailpit
) &
mail_pid=$!
unset MAILPIT_UI_PASSWORD

/opt/keycloak/bin/kc.sh start --optimized --import-realm &
identity_pid=$!
(
    unset KC_DB_PASSWORD KC_BOOTSTRAP_ADMIN_PASSWORD
    exec /opt/keycloak/bin/caddy run --config /opt/keycloak/conf/Caddyfile --adapter caddyfile
) &
proxy_pid=$!

stop_services() {
    trap - EXIT INT TERM
    kill "$identity_pid" "$mail_pid" "$proxy_pid" 2>/dev/null || true
    wait "$identity_pid" "$mail_pid" "$proxy_pid" 2>/dev/null || true
}
trap stop_services EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
wait -n "$identity_pid" "$mail_pid" "$proxy_pid"
