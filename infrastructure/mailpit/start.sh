#!/bin/sh
set -eu

export MP_UI_AUTH="tester:${MAILPIT_UI_PASSWORD:?MAILPIT_UI_PASSWORD is required}"
unset MAILPIT_UI_PASSWORD
exec /mailpit
