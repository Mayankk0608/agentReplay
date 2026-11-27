# AgentReplay

Local AgentReplay development stack with a public site, a synthetic trace demo and signed-in workspace management. See [PHASES.md](docs/PHASES.md) for phase boundaries, [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the system design, and [launch verification](docs/LAUNCH_READINESS.md) for earlier release findings.

## Start the local stack

Requirements are Docker Engine, the Docker Compose v2 plugin, Make and Python 3. Docker Compose 2.40.3 was used for local verification.

Run these commands on the computer where you plan to open the application. A loopback address such as `127.0.0.1` connects to that computer. In a hosted development workspace, use its shared browser or a configured HTTP preview to reach a service running there.

```sh
make init-env
docker compose up --build --wait
```

| Service | Default local address |
|---|---|
| Web | `http://127.0.0.1:3000` |
| API liveness | `http://127.0.0.1:8010/health/live` |
| API readiness | `http://127.0.0.1:8010/health/ready` |
| OpenAPI | `http://127.0.0.1:8010/openapi.json` |

Compose runs PostgreSQL 17.12 and waits for the one-shot Alembic migration before starting the API. The database port stays inside the Compose network. Liveness reports whether the API process responds. Readiness executes a minimal PostgreSQL query and returns HTTP 503 while the database is unavailable.

For a new volume, `make init-env` creates an ignored, owner-only `.env` with independent database passwords, an application signing secret and a local Keycloak administrator password. The command preserves an existing file. `.env.example` lists the variables and optional port overrides. The web service can reach the API on the application network. PostgreSQL is on a separate network.

An existing volume keeps its original PostgreSQL credentials. Set the three password variables to the values already configured for that volume before starting it. Rotate PostgreSQL roles and update `.env` together when changing credentials. Startup preserves the volume.

For an existing Phase 2 `.env`, add independent values for `AGENTREPLAY_SECRET` and `IDENTITY_ADMIN_PASSWORD`. Generate each value with `python3 -c 'from secrets import token_urlsafe; print(token_urlsafe(32))'`. Keep the application secret stable across restarts. Replacing it invalidates existing sessions and ingestion keys.

```sh
make smoke      # Check the web route, static CSS, API, migration record and API role.
make migrate    # Reapply Alembic head using the migration role.
docker compose down
```

Stopping Compose this way preserves the PostgreSQL volume. The API role can connect and use the schema. The migration role can create schema objects. Compose does not give either login administrative privileges.

For a storage-constrained Docker engine, start the already built images in stages. The migration task removes its container after it finishes.

```sh
docker compose up --no-build --wait postgres
docker compose run --rm --no-deps migrate
docker compose up --no-build --no-deps --wait api
docker compose up --no-build --no-deps --wait web
make smoke
```

## Explore the web preview

Open the landing page at `/`, the sample workspace at `/app` or the walkthrough at `/docs`. **Get started** opens Projects when the API is configured and the sample workspace in a web-only preview. The sample workspace links to Execution Traces and Replay Studio. Its fictional trace plays in the browser without an account, provider, API or database connection. With the identity service configured, the account screens continue to Keycloak.

Use the header theme selector to choose Light, Dark, System or Default. Default uses Porcelain on the public site and Obsidian in the workspace. Use Ctrl+K or Cmd+K in the workspace to search its routes and the sample run.

## Create a local account and project

1. Open `http://127.0.0.1:3000/register` and continue to Keycloak. Enter fictional account details for local development.
2. Open Mailpit at `http://127.0.0.1:8025`, follow the verification link and set a password in Keycloak. Use `/recover` and Keycloak’s password reset link to test recovery.
3. Open Projects, create a workspace and create a project. Workspace owners can add an existing account by the ID shown in Account settings, change roles and transfer ownership.
4. Issue a project ingestion key. Copy the one-time value before closing it. Verify the SDK connection by making an authenticated `POST` to `/api/v1/projects/{project_id}/ingestion:check` using an `Authorization: Bearer` header. The response confirms key authentication. Keep the token in a private environment variable.

Project activity summarizes recorded runs over seven or thirty UTC days. Execution history supports searching by agent name or full run ID, filtering by outcome or environment, and sorting by recording time. Open a run to inspect its events or export an eligible recording for strict local replay.

Use `127.0.0.1` for both the application and Keycloak so the loopback callback matches the configured origin. The Keycloak development profile and Mailpit are local test services. Changing the origin for a persisted Keycloak realm also requires updating the permitted application callback in that realm.

`AGENTREPLAY_SITE_URL` can set the origin used for canonical URLs, Open Graph metadata and the sitemap at build time. The default is `http://localhost:3000`. The internal preview carries noindex metadata and blocks crawling.

## Render staging

[render.yaml](render.yaml) defines a staging environment with two free web services and one free PostgreSQL instance. The first service runs Next.js and the loopback-only FastAPI server. The second serves Keycloak and the password-protected Mailpit inbox over HTTPS. Keycloak and FastAPI use separate database roles and schemas. The app migrates the database at startup and removes the migration credentials before starting FastAPI.

After the Blueprint has applied and both services are live, open `/register` on the app's Render URL and use a fictional email address. Open `/mailpit/` on the identity service's Render URL. Sign in as `tester` using `MAILPIT_UI_PASSWORD` from the identity service's Environment settings. Follow the verification link and create a workspace, project and ingestion key in the hosted app.

Set `AGENTREPLAY_API_URL` to the hosted web origin and use the hosted project ID and key to record the example. Strict replay runs through the developer-operated Linux CLI.

The free web services sleep after 15 minutes without traffic and share the workspace's monthly free instance hours. The free PostgreSQL instance expires after 30 days. Use this deployment for temporary demos with synthetic data. [Render Free limits](https://render.com/docs/free)

## Verify code

Use Node 24.22.3 with npm, Python 3.12.14, uv 0.13.9 and Make. The runtime version files and lockfiles define the local and CI toolchains.

```sh
npm --prefix apps/web ci
uv sync --project apps/api --locked --no-python-downloads
make check test audit
npm --prefix apps/web run build
```

`make check` runs formatting, lint and strict type checking for both apps. `make test` runs the API tests. `make audit` checks both dependency lockfiles against advisory data. `make build` builds the three runtime images. With Trivy 0.76.2 installed, `make scan` fails if a runtime image has any reported high or critical advisory. Preview CI reports all such advisories with `make scan-report` and fails on fixable advisories with `make scan-fixable`. CI also builds the Docker images and runs Compose smoke checks.

Run the browser checks against the standalone production build.

```sh
npm --prefix apps/web run build
npm --prefix apps/web exec -- playwright install chromium
npm --prefix apps/web run test:e2e
```

Set `AGENTREPLAY_TEST_CHROMIUM` to an installed Chromium executable to use it in place of the Playwright download. The suite starts the production build on loopback port 3100, exercises navigation and replay, checks accessibility with axe and records local lab performance. Screenshots are saved under `apps/web/test-results/`.

For web-only development, run `npm --prefix apps/web run dev` with the Compose web service stopped or on another port. To run the API outside Compose, use an independently configured PostgreSQL database and a `DATABASE_URL` with the `postgresql+psycopg` driver. In `apps/api`, run `uv run --locked alembic upgrade head` using the migration login, then `uv run --locked uvicorn --app-dir src agentreplay_api.main:create_app --factory` using the API login. Supply credentials through the environment. The Compose setup uses libpq variables for credentials and the database name.

## Builds behind a TLS proxy

If the build environment uses a private certificate authority, pass a trusted PEM bundle as the BuildKit secret `build_ca`. An optional Compose override can supply the same bundle to all three builds.

```yaml
services:
  postgres:
    build:
      secrets: [build_ca]
  api:
    build:
      secrets: [build_ca]
  web:
    build:
      secrets: [build_ca]
secrets:
  build_ca:
    file: ${AGENTREPLAY_BUILD_CA_FILE}
```

Set `AGENTREPLAY_BUILD_CA_FILE` to the bundle path and pass the override after `compose.yaml` with `docker compose -f compose.yaml -f /path/to/proxy.yaml up --build --wait`. TLS verification stays enabled and the bundle stays outside the runtime images.

## Record and replay the fictional refund agent

Set `AGENTREPLAY_API_URL` to your loopback application origin. Set `AGENTREPLAY_PROJECT_ID` to the project ID and load the one-time `AGENTREPLAY_INGESTION_KEY` from a private environment variable. Run from the repository root.

```sh
PYTHONPATH=packages/sdk/src python3 examples/refund_agent.py --revision buggy
PYTHONPATH=packages/sdk/src python3 examples/refund_agent.py --revision fixed
```

Open the failed recording under Projects. Inspect the captured evidence, run diagnostics and download the replay bundle. The CLI requires Linux with libseccomp and supports sequential Python with explicit tool calls and one synchronous Responses adapter.

```sh
export PYTHONPATH=packages/sdk/src:packages/cli/src
python3 -m agentreplay_cli replay --bundle replay.json --agent examples/refund_agent.py
python3 -m agentreplay_cli test --suite examples/refund-regression.json \
  --agent examples/refund_agent.py --candidate-version fixed --report refund-report.json
```

Strict replay checks the agent source digest and substitutes recorded responses in an isolated process. Streaming, parallel boundaries, captured provider exceptions and arbitrary dependency loading are outside the supported profile. Keep bundles private. The regression command emits a payload-free report and exits 0 for passing assertions, 1 for an assertion failure, 2 for an invalid fixture or suite and 3 for an unsafe, unsupported or mismatched replay.

Review and approve assertions from an eligible recording to create a new suite. The [GitHub Actions example](.github/workflows/refund-regression.yml) runs the fictional suite. A hosted check must be configured and observed before it can gate merges or deployments.

## Database maintenance

Run retention from `apps/api` with the selected PostgreSQL connection environment and the runtime role. The first command shows the size of one eligible batch. The second applies your reviewed policy.

```sh
PYTHONPATH=src uv run --locked python -m agentreplay_api.retention --keep-days 30
PYTHONPATH=src uv run --locked python -m agentreplay_api.retention --keep-days 30 --apply
```

The maintenance job processes at most 100 recordings per invocation and removes their derived events, diagnostics and regression approvals through foreign keys. A tombstone rejects stale deliveries during the replay-safe delivery window. Review the desired retention and run scheduling before any hosted rollout. The audit history has its own retention policy.

To verify a backup, use PostgreSQL's custom-format `pg_dump`, restore it into a separately created database using `pg_restore --exit-on-error`, then compare Alembic revisions, row counts and runtime grants. Provision the expected database roles in the restore environment first. Keep the backup private. Verify the identity store and backups separately as part of deployment recovery.
