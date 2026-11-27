# AgentReplay development memory

## 25 November 2026 · Phase 0

### Completed

- Inspected the supplied master development brief and the available preview of the design conversation. The brief provides the detailed product and design requirements and explicitly gates Phase 1.
- Inspected the selected cloud workspace, including accessible Git and agent configuration locations. There was no usable Git checkout, existing implementation or project documentation to preserve. Kept the supplied attachment intact and placed the eight Phase 0 files in the new `/workspace/AgentReplay` project root.
- Created `AGENTS.md` and the seven foundational files under `docs/`. Reviewed them against the brief. Verified the eight-file manifest, 19 internal links, all nine phase sections, the JSON event example, four shared execution mode labels and five documented design contrast ratios.
- Confirmed the working-name and package collisions from public product, repository and registry sources. The dated competitor research is in [COMPETITORS.md](COMPETITORS.md).

### Decisions

| Decision | Reason |
|---|---|
| Modular FastAPI control plane, Next.js web app and PostgreSQL | Supports the trace workflow in one data model and keeps the local MVP manageable. Redis/Celery enter when first-party asynchronous work warrants them. |
| Workspace authorization everywhere, project-bound ingest keys, and scoped exports | Supports multiple tenants while keeping recording and inspection credentials separate. |
| Append-only, versioned events with explicit trace coverage | Supports duplicate retries and partial captures while protecting replay correctness and erasure. |
| Historical playback in the browser and trusted strict replay locally with network denied | The modes have different execution and safety properties. Default the MVP to inspectable and supported behavior. |
| Python explicit instrumentation, one LLM adapter and a sequential strict support matrix | Defines what deterministic matching can demonstrate. LangGraph is conditional on compatibility. |
| Deterministic diagnostics and reviewed CI assertions first | Evidence can be validated without model-provider credentials or external transmission of trace content. |
| Fictional refund eligibility demo | Reproduces a failure with realistic tool boundaries and no real refunds. |
| Industrial Minimalism with Obsidian, Porcelain and Cobalt | Retains the specified three-family design, accessible contrast, restrained hover motion and technical visuals. |
| AgentReplay is an internal working name | Active products/projects use the name and the Python distribution identifier is occupied. |

### Observed environment and verification limits

- Environment inventory reported Node 24.22.3, npm 11.19.1, Python 3.12.14, Git 2.56.1 and Docker CLI and daemon 29.9.2, and Docker Compose 2.40.3. Native `psql` and `redis-server` were unavailable. Project Compose boot and dependency compatibility remain pending Phase 1 checks.
- Phase 0 is a documentation deliverable. Application tests, builds, migrations, rendered UI and replay execution have no implementation to run yet.
- The projectless output location was unavailable on the selected cloud filesystem. The project files remain in the cloud workspace.

### Open decisions

- Before first implementation work, confirm starter runtime/dependency versions, package tooling and Docker/Compose viability. Select the maintained identity provider and development email setup before Phase 3.
- Before finalizing integrations, choose the documented provider method and verify supported Python and optional LangGraph versions. Make one network-denied local runner profile reproducible before promising strict replay support.
- Before processing real trace data, confirm capture policy, retention/backup erasure, hosting and data geography, and any provider transmission for optional diagnostics.
- Before an external release, choose and review a distinct public name and package identifier, release configuration and actual deployment authority.

### Next authorized action

Phase 1 is scoped in [PHASES.md](PHASES.md) and requires explicit user approval. No application run command exists at Phase 0.


## 25 November 2026 · Phase 1

### Delivered

- Revalidated Phase 0 at the start of the phase. The eight planning files were present, the 19 internal links resolved and the trace event example parsed as JSON.
- Initialized the local monorepo. Added the Next.js App Router baseline with strict TypeScript, semantic Obsidian/Porcelain/Cobalt tokens and self-hosted Geist and IBM Plex Mono. The root route confirms that the development web service is running.
- Added FastAPI, SQLAlchemy, PostgreSQL and Alembic. A one-shot migration job applies revision `0001_baseline` before standard Compose API startup. Execution of the baseline creates the Alembic revision record. Application tables belong to subsequent phases.
- Added distinct PostgreSQL migration and runtime logins. The runtime login can connect and use the application schema. The migration login can create schema objects. Docker publishes web and API ports on loopback and keeps PostgreSQL on the internal network.
- Pinned Node 24.22.3, Python 3.12.14, PostgreSQL 17.12 and uv 0.13.9. Added npm and uv locks, Compose images, starter environment settings, Make tasks, documentation and a GitHub Actions workflow.
- Remediated inherited image findings by applying Debian security updates to the API image, removing bundled npm from the standalone web image, and updating Alpine libxml2 and using su-exec for PostgreSQL's startup privilege drop.

### Executed verification

| Check | Observed result |
|---|---|
| Formatting, linting and types | Prettier, ESLint, strict TypeScript, Ruff and strict mypy passed. |
| API tests | Seven passed. Coverage includes liveness with an unavailable database, a minimal readiness 503, OpenAPI health responses and credential-safe configuration errors. |
| Build | The locked Next.js production build passed. Docker build stages wrote all three runtime images using a temporary trusted build CA override for this environment. |
| Compose | Fresh staged startup and the full smoke check passed against PostgreSQL 17.12. Verified served HTML and CSS, API response, the Alembic head and the API role's restricted privileges. Reapplying Alembic left revision `0001_baseline` at head. Restarting PostgreSQL restored readiness in the same API container after readiness returned 503 and liveness returned 200. After the image fixes, the patched API and PostgreSQL passed paired runtime checks and the patched web image served HTML and CSS. |
| Render | Inspected Chromium screenshots at 375 × 800 and 1,440 × 900. Verified the light and dark surface values and the page width at both viewports. |
| Dependency audits | npm reported zero known vulnerabilities. uv found zero known vulnerabilities and zero adverse project statuses across 37 audited packages. |
| Image scans | Trivy 0.76.2 reported zero fixable high or critical vulnerabilities across the patched API, web and PostgreSQL images. |

### Verification limits

- The managed Docker VFS engine reported insufficient storage while finalizing build metadata and during one-command stack creation. It first wrote and tagged the runtime images. Runtime checks used staged startup to limit concurrent containers. The standard `docker compose up --build --wait` path has a pending end-to-end clean exit on an unconstrained engine.
- The GitHub Actions workflow is configured. A GitHub-hosted run remains pending because the local repository has no remote.

### Next phase gate

Phase 2 covers the public site and application shell and requires explicit user authorization. The local operating and verification commands are in [README.md](../README.md).


## 25 November 2026 · Phase 2

### Delivered

- Reconciled the clean repository at `4784a5a` with the Phase 1 record. Phase 2 was the first incomplete phase. The existing FastAPI application, migrations and PostgreSQL runtime configuration were retained.
- Added the editorial landing page, public product, developer, integrations, pricing, security and changelog pages, documentation with in-page navigation, account layout previews, and a custom 404. The preview includes page metadata, a local sitemap, a favicon and noindex directives.
- Added a responsive sample workspace with overview, filterable execution history and Replay Studio. It includes a collapsible sidebar, mobile navigation, breadcrumbs, command-palette search, notifications, account and Help. Filters and search show usable empty states. Workspace routes include Next.js loading and error boundaries.
- Used one typed synthetic refund trace in both demos. The step list, graph, inspector and playback controls share selection. The fixture shows why the recorded eligible decision conflicts with the 30-day policy. Inputs and outputs are available to inspect.
- Applied the existing Obsidian, Porcelain and Cobalt palette and Geist and IBM Plex Mono typography. Saved preferences work before hydration. Scoped tokens keep the demo Obsidian, the account form Porcelain and the workspace Obsidian by default. Added responsive navigation, visible focus and reduced motion.
- Updated the Compose smoke check to recognize the new landing page. Added Playwright, axe and lab performance checks to the web tooling and the existing GitHub Actions workflow.

### Executed verification

| Check | Observed result |
|---|---|
| Build, formatting, lint, types | The standalone Next.js production build, Prettier, ESLint, TypeScript, Ruff and mypy passed. Compose configuration parsed successfully. |
| Browser behavior | 11 Playwright tests passed against the standalone build in Chromium 156. Covered public navigation and 404, account layout links, trace synchronization, empty filters, search and keyboard focus return, theme persistence, system preference and pre-hydration colors. |
| Responsive and accessibility | Inspected landing and Replay Studio screenshots at 375, 768, 1,024 and 1,440 px. Verified keyboard use, reduced motion and 320 px reflow. Axe reported zero violations across the six tested route and viewport combinations. Fixed scoped theme colors, narrow-header overflow and accessible labels found by the earlier checks. |
| Performance | One cold, unthrottled loopback navigation in Chromium 156 at 1,440 × 900 reported FCP 228 ms, LCP 228 ms, INP 16 ms and CLS 0. This is a local lab sample. Field performance remains unmeasured. |
| Backend and audits | All seven existing API tests passed. npm and uv reported zero known dependency vulnerabilities. |

### Limits and next phase gate

- The workspace contains a synthetic fixture. The account screens leave credential fields disabled. Real identity, workspace membership and project operations are Phase 3 work. Recording and strict replay still belong to their assigned phases.
- Pricing is upcoming. Public contact information, legal material and release naming remain pending. The preview is local.
- GitHub-hosted CI and a full Compose rebuild were outside this phase's local verification. The Phase 1 Docker VFS storage limitation remains recorded above. The standalone production web process was tested directly.
- Phase 3 awaits explicit user authorization.


## 25 November 2026 · Frontend design audit

- Ran the standalone production frontend in Chromium 156. Captured all 14 preview routes and a missing-route response at 375 and 1,440 px before and after the changes. Inspected dark public pages, the light workspace, the scrolled mobile drawer, replay, search and filter empty states, and the disabled account layouts.
- Retained the Obsidian, Porcelain and Cobalt palette and the Geist and IBM Plex Mono hierarchy. Reduced secondary page heading scale and spacing, replaced repeated generic blue actions with links to the relevant content, and flattened the overview execution row. Styled the existing select and FAQ controls with the same visual language. Account screens now identify their preview state and emphasize the active demo link.
- Fixed a 39 px horizontal overflow in the 375 px execution table. It keeps Duration visible and places the agent beneath the run ID on narrow screens. Clearing filters returns focus to the search input.
- Fixed the mobile workspace drawer that opened at −144 px after a 200 px scroll. It now starts at the sticky toolbar's 56 px bottom edge, focuses the current route and restores the toggle on Escape. Notifications and Account close on Escape.
- The replay slider previously showed event index 3 of 4 beside a 416 of 640 ms label. The rail now maps recorded elapsed time, uses event ticks and keeps the tree, graph and inspector synchronized. Keyboard step jumps, pointer scrubbing, play and pause, and focus on the failure inspector were exercised.
- Captured the workspace loading and error boundaries using a temporary local route with a controlled delay and client error. Retry recovered the route. Removed the fixture and rebuilt the preview. The real 404 and existing empty states were tested through their normal routes.

### Verification and limits

- Formatting, lint, type checks and the standalone production build passed. All 13 Playwright tests and seven existing API tests passed. Axe reported zero violations across the six tested route and viewport combinations. No page overflow was reported across the 30 final route and width captures. Additional reflow checks covered 320, 768 and 1,024 px.
- Verified the 220 ms primary hover, 1 px lift, arrow motion, pressed scale and reduced-motion behavior. The last local Chromium lab sample at 1,440 × 900 reported LCP 216 ms, INP 16 ms and CLS 0.
- Account validation and submission remain unavailable in the disabled previews. Recorded playback uses the synthetic trace. Live execution and strict replay were outside this audit. Coverage used Chromium and viewport emulation. Other browser engines, physical devices and screen reader sessions remain unverified.


## 25 November 2026 · Pre-launch audit

- Verified the Phase 2 checkout and the existing frontend audit edits against the implemented routes, OpenAPI operations, database bootstrap, dependency locks and CI. The customer launch remains blocked. Real authentication, tenant isolation, ingestion, SDK, strict replay and regression gates remain assigned to future phases.
- Removed default Compose database passwords, added `make init-env` with owner-only credentials, and separated the web and database networks. Verified no overwrite, missing-variable errors and loopback port configuration. Existing volume passwords require a separate rotation if they used the previous defaults.
- Made `make scan` gate on all high and critical image advisories. Preview CI now prints all such advisories and preserves the fixable-only preview gate. Trivy scanned cached foundation images and reported 2 critical and 100 high matches on the API, 1 critical and 38 high on the web, and zero on PostgreSQL. Trivy listed no fixes for the detected package versions. The strict scan failed as expected.
- The standalone production build, 13 Chromium tests, seven API tests, formatting, lint, type checks and application dependency audits passed. The Chromium playback probe saw no requests during interactions. PostgreSQL 17.12 verified role bootstrap, repeatable migration and API outage/recovery. Readiness also returned 200 before the baseline migration, confirming it only checks database connectivity.
- Compose and Dockerfile validation passed. A fresh image build and full Compose smoke run were omitted due to local VFS storage limits. Hosted CI, deployment controls and release-candidate image scans remain open. See the [launch readiness report](LAUNCH_READINESS.md) for evidence and exit criteria. No phase advanced.


## 25 November 2026 · Phase 3

- Added Keycloak 26.8.2 identity ownership, Mailpit v1.34.0 local email, an OIDC same-origin callback using PKCE, signed ID-token validation, opaque eight-hour sessions, and session and CSRF checks. The synthetic preview remains usable independently of identity services.
- Added PostgreSQL workspace memberships and role checks, project settings, key issue and scoped connection check, key rotation/revocation, and minimized security audit records. Account deletion checks workspace ownership, removes the local profile and sessions, and records a keyed identity tombstone. Keycloak retains its separate credential record. Account settings and ownership transfer are available in Projects.
- The production Next.js build, static checks, 13 preview browser tests and seven API tests passed. A separate Chromium journey passed against live PostgreSQL 17.12, Keycloak and Mailpit. It verified email setup and password reset, scope across two tenants, CSRF and origin failures, viewer policy, key masking, rotation and revocation, and ownership transfer. npm and uv dependency audits reported zero known vulnerabilities, with 41 Python packages audited.
- Compose configuration parsed. Real services ran natively to work around the managed Docker VFS quota. Clean Compose, GitHub-hosted CI, optional GitHub OAuth and production identity operations remain open.


## 25 November 2026 · Phase 4

- Added a Python recorder for explicit sequential function and tool calls, one synchronous Responses API adapter and checkpoints. Capture defaults to metadata. Exact allowlists and size limits bound arguments and results. Batches and retries are bounded, and the SDK exposes per-recorder sent/unsent counts.
- Added PostgreSQL agents, versions, runs, events and scoped deletion tombstones. The API authorizes `trace:write` keys, serializes writes per run, validates data and parent relationships, distinguishes partial coverage and execution outcome, and makes exact retries no-ops. The signed-in workspace shows filtered history and fetches step payloads on demand. JSON exports require a role with export access.
- The live Chromium integration recorded both fictional refund revisions to PostgreSQL, checked the inspector, and verified signed pagination, out-of-order completion, concurrent exact retries, conflicting retries, restricted field rejection and denied cross-tenant exports. The standalone web build, static checks and baseline API tests passed. Load targets and optional LangGraph support remain pending.


## 25 November 2026 · Phase 5

- Added authorized Replay Studio for persisted runs with recorded playback controls, shared selection between steps, graph and inspector, partial coverage labels and on-demand display of stored data. Added replay-bundle eligibility and audited downloadable fixtures.
- Added the local Python CLI for supported sequential calls on Linux using libseccomp. The worker starts with a stripped environment, closed extra file descriptors and a syscall allowlist. Supported boundaries return inert recorded results and stop on a mismatch or incomplete sequence. Bundles and trusted source files have separate SHA-256 checks.
- The browser journey exported the eligible fictional refund recording and the production API bundle reproduced the historical application failure. Fourteen API and runner tests passed, including sentinel isolation, mismatches and timeout. The browser suite and production Next.js build passed. The support matrix excludes streaming, parallel calls, captured provider exceptions and arbitrary dependency loading.


## 25 November 2026 · Phase 6

- Added bounded deterministic diagnostics and persistent evidence scoped by workspace, project and run. Repeated analysis of the same event set reuses the saved result. A larger capture requires a new analysis. This ruleset is synchronous and does not call a model or need a broker.
- Added reviewed, versioned regression fixtures and typed assertions. The browser verified diagnosis, source evidence, approval and cross-tenant denial. The exact suite produced by that workflow is retained as the fictional CLI and CI example.
- The isolated CLI produced a failing assertion report and exit status 1 for the buggy version and a passing report and exit status 0 for the fixed version. Neither report embeds fixture content. The GitHub workflow invokes the same command and uploads the report. The repository has no hosted workflow run to inspect.


## 25 November 2026 · Phase 7 local verification

- The production web build and signed-in stack were left running at `http://127.0.0.1:3101` in the workspace. FastAPI readiness, Keycloak discovery and Mailpit responded. The API returned a private, non-cacheable 401 for a signed-out profile request.
- Formatting, lint, static types, 16 Python tests, 13 preview browser tests and the full authenticated Chromium journey passed. The persisted Replay Studio reflowed at 375, 768, 1,024 and 1,440 px. Fixed the low-contrast native button treatment found by axe. The repaired Studio passed the scoped axe check at 375 px. A single cold preview lab sample reported LCP 492 ms, INP 16 ms and CLS 0.
- Built and installed the SDK and CLI wheels in a clean scratch environment. The installed CLI returned 0 for the fixed revision and 1 for the buggy revision. Actionlint checked both GitHub workflows. Application audits reported zero known vulnerabilities across npm and the 41 audited Python packages. Twenty isolated replays reproduced the historical failure, with a local median of 154 ms and p95 of 239 ms including startup.
- Applied fresh PostgreSQL migrations, verified model alignment, restored a custom-format test backup, and confirmed row counts, revision and grants. Retention dry run preserved all rows. The apply test removed the old fictional recording and its derived evidence and approvals, preserved the recent run and created a tombstone.
- Compose and Dockerfile validation passed. The managed VFS volume had less than 100 MB free, so a fresh Docker build, Compose smoke run and release image scan remain open. Hosted CI and deployment remained unavailable. Phase 8 remains gated on MVP release acceptance and capability-specific review. See the [current launch verification](LAUNCH_READINESS.md).

## 27 November 2026 · Project console and backend verification

- The landing page now routes **Get started** to signed-in Projects when an API origin is configured. The separate sample retains its labeled synthetic trace. The project layout uses compact workspace controls, section links and one column for recorded activity and history. Replay Studio returns to the correct workspace and project.
- The existing FastAPI and PostgreSQL service now exposes workspace-scoped activity totals and UTC daily counts. Search accepts an agent name or full run ID. Run lists support an exact environment filter and both chronological orders, with pagination bound to each view. Existing unfiltered cursors remain valid. The update adds no schema revision, dependency or service.
- `make check test` passed, including formatting, lint, types and 16 Python tests. The Next.js production build and 14 Chromium tests passed. The signed-in flow used PostgreSQL 17.12, Keycloak and Mailpit. It checked tenant and viewer access, key handling, activity, filtering, stored Replay Studio and CLI regression outcomes. Inspected desktop and mobile captures, checked reflow at 375, 768, 1,024 and 1,440 px, and passed scoped axe checks for Projects in both themes and stored Studio at 375 px.
- A sequential benchmark against isolated PostgreSQL 17.12 and FastAPI measured p95 19.9 ms for 100-event commits and 12.6 ms for the first 50 results in a 10,000-run project. The exact retry returned 100 duplicates and accepted zero events. The production landing page lab run measured LCP 232 ms, INP 16 ms and CLS 0. See methodology and outstanding container, hosted and field verification in the [launch report](LAUNCH_READINESS.md).

## 27 November 2026 · Windows Docker Compose recovery

- PostgreSQL rejected the configured passwords for both the migration and API roles on an existing volume. Updated both role passwords through the local PostgreSQL socket and verified both logins over TCP. The stack reused the existing volume.
- `docker compose up -d --no-build --wait --wait-timeout 120` started the API and the migration job exited with status 0. The first smoke check timed out at Keycloak discovery. After that endpoint responded, `python scripts/smoke.py` passed and verified the web app, API readiness, Alembic head `0004_analysis`, restricted API grants, Keycloak discovery and Mailpit. Fresh image builds and release scans remain pending.

## Render staging preparation

- Added `render.yaml` for the AgentReplay staging environment. Its four compute services use the same region. The web app reaches the API privately and Keycloak sends verification mail to Mailpit over private SMTP. Render generates the passwords and signing secret.
- The API pre-deploy initializes its PostgreSQL login and migrates under the database owner. The API start command removes the migration connection variable. Disposable PostgreSQL verified two migration passes, rejection of a mismatched API password and Alembic head `0004_analysis` with a login that lacks schema creation privileges.
- Render's published JSON Schema accepted the Blueprint. The staging Mailpit image rejected unauthenticated inbox access and captured a synthetic SMTP message. The optimized Keycloak image imported the realm into a fresh local PostgreSQL database, accepted the configured HTTPS callback and delivered a verification message containing the expected identity hostname.
- Render deployed the free frontend from commit `5d2cc89`. The landing page and synthetic Replay Studio returned successful HTTPS responses. The frontend was deployed directly at workspace level so the full Blueprint can adopt it by name. The paid services and hosted account, mail and recording checks remain pending.

## 28 November 2026 · Render Free staging

- Replaced the initial staging Blueprint after Render required payment information for the paid resources. The revised Blueprint targets the existing AgentReplay web service, adds a Keycloak and Mailpit web service, and provisions one free PostgreSQL 17 instance. Both compute services specify the free plan in Oregon.
- FastAPI listens on loopback alongside Next.js. Keycloak and the password-protected Mailpit inbox run behind one public HTTPS endpoint with loopback SMTP. The staging database uses separate API and identity roles and schemas. The API container runs migrations at startup and uses the restricted login for requests.
- Render's JSON Schema accepted the free Blueprint. Both Docker images built and started under 512 MiB caps. The local probe used a restricted PostgreSQL owner, applied migrations twice, served the landing page and Replay Studio, and routed registration to Keycloak. Keycloak sent a synthetic verification email to Mailpit, whose inbox rejected unauthenticated requests. Hosted account, mail, ingestion and regression checks are pending.
