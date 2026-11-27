.PHONY: init-env up down build migrate check test audit smoke scan scan-fixable scan-report

scan_exit_code = 1

init-env:
	python3 scripts/init_env.py

up:
	docker compose up --build --wait

down:
	docker compose down

build:
	docker compose build

migrate:
	docker compose run --rm migrate

check:
	cd apps/web && npm run format:check && npm run lint && npm run typecheck
	cd apps/api && uv run --locked ruff format --check . ../../scripts ../../packages ../../examples && uv run --locked ruff check . ../../scripts ../../packages ../../examples && uv run --locked mypy

test:
	cd apps/api && uv run --locked pytest

audit:
	cd apps/web && npm audit
	cd apps/api && uv audit --locked --preview-features audit-command

smoke:
	python3 scripts/smoke.py

scan scan-report: scan_flags = --ignore-unfixed=false
scan-fixable: scan_flags = --ignore-unfixed
scan-report: scan_exit_code = 0
scan scan-fixable scan-report:
	@status=0; \
	for image in agentreplay-api:local agentreplay-web:local agentreplay-postgres:local quay.io/keycloak/keycloak:26.8.2 axllent/mailpit:v1.34.0; do \
		trivy image --image-src docker --scanners vuln --severity HIGH,CRITICAL \
			$(scan_flags) --exit-code $(scan_exit_code) "$$image" || status=1; \
	done; \
	exit "$$status"
