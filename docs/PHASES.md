# AgentReplay development phases

**Current phase:** Phase 7 verification · **Implementation gate:** The user authorized the remaining implementation in phase order

P0 covers the working vertical slice, security and correctness. P1 covers integration breadth and usability. P2 covers advanced or optional features. Work in reviewable changes with the dependency, verification and exit criteria below. An open critical failure blocks progression. Update this file and [MEMORY.md](MEMORY.md) after each phase.

| Phase | Status | Depends on |
|---|---|---|
| 0 Planning and architecture | Complete, documentation verified | Project brief and workspace inspection |
| 1 Foundation | Complete, staged runtime verified | 0 |
| 2 Public site and application shell | Complete, local preview verified | 1 |
| 3 Authentication and projects | Local account and project journey verified | 1 and 2 shell |
| 4 SDK and recording | Local recorder and trace history verified | 3 |
| 5 Replay Studio | Local strict replay and recorded UI verified | 4 |
| 6 Diagnostics and regression | Local evidence and regression gate verified | 5 |
| 7 Launch readiness | Local checks passed, hosted release gates open | 0–6 |
| 8 Advanced capabilities | Backlog | MVP acceptance and capability-specific review |

## Phase 0 · Planning and architecture

- **Objective.** Establish a production-oriented design and an achievable MVP.
- **Tasks.** Inspect the workspace and existing repository state. Establish constraints, personas and acceptance criteria. Define boundaries, tenant model, event and API contracts, strict replay policy, design tokens and prioritized phased backlog. Research competing products and the working name. Add all seven planning documents and root AGENTS.md.
- **Verification.** Review the documents against the brief. Validate internal links, JSON example syntax, design contrast calculations and cross-document terminology. Record incomplete inputs and pending implementation tests.
- **Exit.** The eight files are complete and coherent. Implementation is gated on explicit approval.

## Phase 1 · Foundation

- **Objective.** Make a clean development environment boot, migrate and pass basic checks.
- **P0 tasks.** Confirm compatible Node, Python, PostgreSQL and package tooling. Establish Next.js/strict TypeScript and FastAPI/SQLAlchemy foundations. Add an Alembic migration baseline, liveness/readiness, Compose services, environment placeholders and task shortcuts. Add base UI tokens, formatting, static analysis and production builds. Document runtime, configuration and commands. Add dependencies and services only for the active phase.
- **Verification.** Build from a clean workspace, run health checks, exercise fresh migration and repeatable startup, run formatting, lint, type checks, baseline tests and dependency scan. Add image scanning when images build in CI.
- **Exit.** A new contributor can start web, API and PostgreSQL, apply migrations and run documented checks without real secrets, cloud provisioning or paid services.
- **Evidence.** The Next.js build, formatting, linting, strict type checks, seven API tests, dependency audits and staged Compose checks passed. Trivy reported zero fixable high or critical findings across the three runtime images. The local Docker metadata export error and GitHub CI status are recorded in [MEMORY.md](MEMORY.md). Run commands are in [README.md](../README.md).

## Phase 2 · Public site and application shell

- **Objective.** Establish the design system and shell with a credible product demonstration.
- **P0 tasks.** Shared accessible components, actual navigation and responsive shell, intentional loading/empty/error states, accessibility and theme from first paint. Include actual product demo interactions with clearly labeled synthetic trace data.
- **P1 tasks.** Deliver landing story, documentation navigation, metadata, auth layouts, pricing as upcoming when appropriate and the app shell with navigation, search entry, notifications, command palette, account and Help. Expand public feature, developer, integrations, pricing, security, changelog and contact pages as content becomes substantive. Keep legal material under review and use conditional consent tooling only where relevant.
- **Verification.** Inspect screenshots at 375, 768, 1,024 and 1,440 px. Use Playwright for theme persistence, demo and navigation, and axe plus manual keyboard/reduced-motion/zoom checks. Record performance with documented conditions.
- **Exit.** The demo's interactive tree, timeline or inspector works as presented. Implemented links and CTA paths are usable. Original design and states match [DESIGN.md](DESIGN.md).
- **Evidence.** The standalone build, 11 browser tests, six axe checks and seven API tests passed. Reviewed landing and replay renders at 375, 768, 1,024 and 1,440 px. The lab sample, release boundaries and pending checks are in [MEMORY.md](MEMORY.md).

## Phase 3 · Authentication and project management

- **Objective.** Establish real tenancy and shorten the path to instrumenting a project.
- **P0 tasks.** Select the maintained auth solution and configure development email. Implement real registration, verification, login/logout, reset/recovery, session expiry, profile and account deletion/ownership transfer. Add workspaces, role-scoped memberships, project creation/configuration/deletion, ingestion key issue/rotation/revoke and audit. Design and validate onboarding path through SDK check.
- **P1 tasks.** Configure GitHub OAuth when credentials and callbacks are available, implement account preferences and related onboarding polish.
- **Verification.** Exercise session rotation and expiry, CSRF, origin policy, rate limits, validation, project CRUD, key lifecycle and restricted exports/queries using two unrelated tenants and multiple roles. Test actual email links against a local sink and failure when mail is unconfigured.
- **Exit.** An authorized new user can verify identity, make a workspace/project and generate and revoke an ingestion key. Tenant isolation is tested on every implemented resource path.
- **Evidence.** Chromium exercised registration, Mailpit verification, password setup and reset, two independent workspaces, denied cross-tenant reads, viewer and owner policy, CSRF and origin checks, ownership transfer and key rotation and revocation. PostgreSQL 17.12 applied the migration twice. Hosted CI and optional GitHub OAuth remain unverified. [Development memory](MEMORY.md)

## Phase 4 · SDK and execution recording

- **Objective.** Capture real executions and inspect stored history.
- **P0 tasks.** Implement Python recording scope, function/tool wrappers, one LLM integration and versioned contract. Add capture policy/redaction, bounded batching and retry, parent-child spans, errors, checkpoints, metadata and usage where available. Deliver authenticated ingestion, conflict/duplicate handling, partial coverage, trace listing/detail, secure export and a repeatable fictional success/failure agent. Wire first successful recording to onboarding.
- **P1 tasks.** Add one supported LangGraph integration if compatible, richer filters and sorting, overview measures based on actual runs and selected chart summaries.
- **Verification.** Exercise actual recorder-to-API-to-PostgreSQL behavior with identical and conflicting retries, out-of-order batches, partial and terminal events, concurrency, oversized/invalid payloads, redaction, key isolation/revocation and unavailable API. Test query pagination and authorization with realistic data. Capture SDK overhead and API p95 baseline.
- **Exit.** A user connects the SDK and sees authorized real persisted traces. Duplicate retries add zero events, accepted events match stored coverage and the agent survives a telemetry failure.
- **Evidence.** The Python recorder sent fictional failing and fixed runs through the same-origin API to PostgreSQL. Both appeared in browser history. The integration verified out-of-order completion, simultaneous exact retries, conflict and restricted-field rejection, signed cursors and tenant-scoped export. Additional load and optional-adapter checks remain pending. [Development memory](MEMORY.md)

## Phase 5 · Replay Studio

- **Objective.** Inspect a historical run and reproduce the supported failure offline.
- **P0 tasks.** Build execution tree, graph, selected step inspector and timeline with synchronized event selection. Add recorded playback and accessible navigation. Export a versioned bundle and build the trusted local strict runner, support checks, egress denial, mismatch handling and mode indicators. Show coverage gaps and eligible actions.
- **P1 tasks.** Add resizable panels, graph pan/zoom/minimap/fit, checkpoints and failure navigation, speeds, keyboard shortcuts, structured and raw JSON, copy actions and responsive tablet/mobile panels.
- **Verification.** Test reconstruction with missing parents and events, control sync, graph-independent navigation, fixture/redaction eligibility, exact replay, missing/out-of-order/changed calls, unsupported operations, egress denial, timeouts and zero live calls. Inspect rendered layouts and keyboard operation.
- **Exit.** Recorded playback runs no agent code. The supported failure reproduces locally from its fixture without external side effects, and incomplete or mismatched replay stops with an intelligible reason.
- **Evidence.** Verified authorized bundle export and reproduction of the historical refund failure by the Linux CLI. Sentinel tests denied live callbacks, sockets, new file opens and inherited secrets. Tests also exercised change, missing and unused calls, fixture digest, source drift and timeout. [Development memory](MEMORY.md)

## Phase 6 · Diagnostics and regression testing

- **Objective.** Turn the refund eligibility incident into a repeatable CI gate.
- **P0 tasks.** Implement deterministic diagnostic categories and scoped evidence links, reviewed regression assertions, versioned fixtures, CLI commands and exit codes, machine-readable reports and a GitHub Actions example with verified job failure. Add PostgreSQL-backed job state, Redis and Celery as required for diagnostics and retention. Support bounded progress/retry and audit.
- **P1 tasks.** Optional LLM adapter behind explicit provider/data routing configuration. Add evidence review, hypotheses with verification status, metrics and report UX. Expand policy and timing assertions where semantics are defined.
- **Verification.** Test job retry/duplicate delivery, evidence tenant isolation, prompt injection handling with tools absent, unsupported evidence validation, regression assertions and CLI exit paths. Run the same workflow on buggy and fixed revisions, upload both reports and verify the failed workflow and configured check gating where applicable.
- **Exit.** The end-to-end flow in [PRD.md](PRD.md) is demonstrated with mocked providers, reproducible data and actual outcomes. Diagnostic failure is visible and deterministic evidence stays usable.
- **Evidence.** The browser journey persisted deterministic findings, selected the linked policy event, approved and downloaded a scoped regression suite, and confirmed denial across tenants. The real isolated CLI returned 1 for the faulty revision and 0 for the fixed revision, with payload-free JSON reports. The included workflow has the same gate command and remains to be verified on hosted CI. [Development memory](MEMORY.md)

## Phase 7 · Launch readiness

- **Objective.** Establish local MVP quality and readiness for an explicitly approved launch.
- **P0 tasks.** Run security and isolation verification, retention/deletion and backup/restore procedures, key/session checks, dependency and image scanning, WCAG review, responsive QA, reproducible performance measurements, CI verification and deployment preparation. Resolve the working name before public artifacts and review legal and security copy. Document SDK quick start, API reference, replay limitations, security, troubleshooting, test reports and measured limits.
- **P1 tasks.** Complete applicable product/docs routes and UX backlog. Improve monitoring and operations where findings warrant it.
- **Verification.** Run all project checks from a clean environment, a multi-tenant security matrix, migration/restore drills, Playwright and manual accessibility, Web Vitals and actual end-to-end regression evidence. Confirm operational rollback with the chosen hosting design before deployment.
- **Exit.** No unresolved critical defects. MVP criteria are verified, limitations documented and any release-specific approvals are obtained before real deployment.
- **Early audit.** An independent review of the Phase 2 checkout found the MVP and deployment gates still open. Local configuration and image-scan visibility were hardened. The Next.js production build, 13 browser tests, seven API tests and isolated PostgreSQL 17.12 checks passed. The strict image scan rejected the cached API and web images. Phase 7 remains pending. [Launch readiness report](LAUNCH_READINESS.md)
- **Current evidence.** The production web build, local API, native PostgreSQL, Keycloak and Mailpit serve the tested localhost stack. Sixteen Python tests and fourteen Chromium tests passed across the preview and signed-in journeys. Fresh migration, backup and restore, retention, dependency audits, and twenty strict replays passed locally. Fresh container smoke, image remediation and hosted deployment and CI remain open. [Launch verification](LAUNCH_READINESS.md)
- **Workspace update.** The configured landing page opens real Projects. The signed-in console now shows scoped activity and searchable, filterable execution history. The standalone build, 16 Python tests and 14 Chromium tests passed on the updated source. The documented local ingestion and history latency targets passed with synthetic data. [Launch verification](LAUNCH_READINESS.md)
- **Windows Compose recovery.** Synchronizing the migration and API role passwords with Compose restored startup on an existing PostgreSQL volume. The migration job exited with status 0, and the smoke check passed on retry. [Development memory](MEMORY.md)
- **Render staging.** The free Render frontend serves the verified landing page and synthetic Replay Studio. Render's published JSON Schema accepted the revised Blueprint for two free web services and one free PostgreSQL instance. Local Docker checks under 512 MiB caps verified repeat migrations, registration routing and a verification email in the protected inbox. Hosted identity, Mailpit, ingestion and regression verification remain pending. [Development memory](MEMORY.md)

## Phase 8 · Advanced capabilities

- **Objective.** Extend the supported workflow after MVP acceptance with measured demand.
- **P2 tasks.** Design experimental branching, changed prompts/models/tool outputs, side-by-side comparisons, breakpoints, bookmarks, annotations and cost attribution. Consider semantic failure search, historical retrieval, classification, Isolation Forest, clustering, graph incident analysis and cost/latency prediction with labeled data and baselines. Add wider framework/CI integrations including Jenkins and GitLab CI, collaboration, more OAuth providers and MFA, enterprise isolation, billing and retention controls, and a separately assessed hosted runner. Introduce object storage, pgvector, ClickHouse, advanced OpenTelemetry/Prometheus/Grafana, Terraform, Kubernetes and ArgoCD only when warranted.
- **Verification.** Create capability-specific security, isolation, evaluation, workload, data privacy and rollback checks. Hosted execution needs a separate threat model, hardened boundary, resource/time limits and policy verification. Validate CI integrations using actual status behavior.
- **Exit.** Each capability has independently reviewed scope, evidence and record in MEMORY.md.

## Definition of done

Verify working behavior through normal entry points, UI alignment, backend integration, authorization, loading/empty/error states, relevant tests and documentation. Resolve critical regressions and remove any credential exposure. For visual work inspect rendered UI and interactions. For backend work use realistic integration tests. After each phase record what changed, paths, decisions, executed checks and outcomes, limitations, deferred features, run commands and the next authorized phase. Record unexecuted work as pending.
