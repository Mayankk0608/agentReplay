# AgentReplay launch verification

**Local MVP verified. Customer launch remains on hold.** The local stack now runs the main product journey with fictional data. A developer can register, configure a tenant and key, record a failure, inspect the stored evidence, reproduce it offline and gate a candidate change with a reviewed regression test.

## Current evidence

| Area | Verified result |
|---|---|
| Implementation | Phases 3–6 delivered the local MVP path. The browser test used Keycloak, Mailpit, the Next.js production server, FastAPI and PostgreSQL 17.12. It exercised account setup and recovery, separate tenant workspaces, key scope and revocation, SDK ingestion, stored playback, diagnostics and regression approval. |
| Recording | A fictional failing and fixed run persisted through the SDK. Simultaneous exact retries added zero events. An out-of-order run reached complete coverage, conflicting and restricted-field batches were rejected, and cursor and export scope were enforced. |
| Project console | The production web build opens the configured workspace from **Get started**. Browser checks validated PostgreSQL-backed activity, tenant and viewer access, bounded dates, exact run lookup, environment filtering, chronological paging and return navigation from a stored recording. |
| Replay | The authenticated bundle reproduced the recorded failure 20 of 20 times. Local worker median was 154 ms and p95 was 239 ms, including process startup. Sentinel tests verified that the runner substitutes recorded outcomes and blocks socket creation, new file access and inherited credentials. |
| Regression | The browser-approved fixture returned exit 1 for the faulty candidate and exit 0 for the fixed candidate. Both wrote payload-free reports. The versioned fictional fixture exercises the same command used by the included CI example. |
| Database operations | Alembic installed a clean schema and reported no model divergence. A PostgreSQL custom-format backup restored the expected row counts, revision and grants into an independent database. A retention dry run preserved data. Applying the test policy removed the old fictional run and its derived evidence and suites, preserved the recent run and created a retry tombstone. |
| Local build | Next.js production build and migration startup completed. Standalone execution uses PostgreSQL, Keycloak and Mailpit running natively because the managed Docker VFS filesystem has limited free storage. |
| Test suites | 16 Python tests and 14 Chromium tests passed, including the account-to-regression journey. Projects and stored Replay Studio reflowed at 375, 768, 1,024 and 1,440 px. Scoped axe checks passed for Projects in both themes and stored Studio at 375 px. |
| Packaging and workflow validation | The SDK and CLI wheel builds passed. Actionlint validated the foundation and refund regression workflows. |
| Dependencies | npm reported zero known vulnerabilities. uv reported zero known vulnerabilities and no adverse statuses across 41 audited packages. This evidence covers the application dependency locks. |

## Local performance · 27 November 2026

The API ran in a single worker over loopback against native PostgreSQL 17.12 with a fresh Alembic schema. The benchmark seeded one synthetic project with 10,000 run summaries. Authenticated reads returned the first 50 summaries or all 30 daily activity buckets. Signed ingestion requests each sent 100 synthetic events for a new run. Each series used one HTTP connection, three warmups and 25 sequential timed requests. Measurements include reading the response body. A final exact retry accepted zero events and returned 100 duplicates in 6.6 ms.

| Operation | Median | p95 | Representative payload | Errors |
|---|---:|---:|---:|---:|
| First 50 run summaries | 8.5 ms | 12.6 ms | 14,558-byte response | 0 / 25 |
| 30-day activity | 18.4 ms | 23.5 ms | 1,480-byte response | 0 / 25 |
| Commit 100 events | 17.2 ms | 19.9 ms | 25,053-byte request | 0 / 25 |

The ingestion and history results meet the local targets in the [PRD](PRD.md). Concurrent traffic and production infrastructure still need measurement. One cold, unthrottled Chromium landing-page navigation measured LCP 232 ms, INP 16 ms and CLS 0.

## Release gates still open

| Severity | Gate |
|---|---|
| Critical | **Verify and scan the actual release images.** The historical API and web images still have unresolved advisories recorded below. A clean Compose build, full container smoke test and scan on the release artifacts remain necessary. The Compose model and three Dockerfiles passed static validation. |
| High | **Verify hosted deployment and CI.** The checkout lacks a hosted application target, configured GitHub required checks and an observed hosted CI run. Production TLS, secret storage, identity operation, coordinated migrations, backups, alerts and rollback need verification on the chosen deployment. The local PostgreSQL restore does not exercise hosted service recovery. |
| High | **Approve data and identity policies.** Confirm retention, deletion and restore procedures for live trace data and the production identity store. Application account deletion removes application sessions and records a keyed tombstone. Keycloak owns its separate credential lifecycle. |
| Medium | **Verify supported browsers, accessibility and production performance.** Browser verification used Chromium with emulated viewports. Physical devices, screen readers, other browser engines, field Web Vitals and concurrent production load remain open. |
| Low | **Resolve public naming and copy.** The working name is internal. Review public naming, legal copy and the cited package collision before external publication. [Competitor research](COMPETITORS.md) |

Phase 8 remains gated on MVP release acceptance, measured demand and the capability-specific reviews in the phase plan. See the [phase plan](PHASES.md) and [development memory](MEMORY.md) for the verification boundary.

## Historical Phase 2 audit

**Phase 2 decision — Hold the customer launch.** The checkout supports a local preview with fictional traces and a health-check API. It lacks the identity, ingestion, replay and regression capabilities required for the MVP. The current evidence supports continued local evaluation with synthetic data. Customer trace ingestion and public deployment remain blocked.

**Audit date** 25 November 2026  
**Scope** Checkout at `3b12ac3`, the existing frontend audit edits and the targeted changes listed below. Separately identified container images came from the earlier foundation build.

### Findings

Critical marks a release-blocking security or core product requirement. High marks a significant risk that needs closure before launch. Medium marks a verified weakness or a material verification gap. Low marks a documentation or positioning issue. The scope column distinguishes gaps in the proposed service from defects in the working preview.

| ID | Severity | Scope and status | Evidence and required action |
|---|---|---|---|
| C1 | Critical | MVP identity and isolation · Open | The account forms disable credential fields, and FastAPI exposes only two health operations. No identity provider integration, session lifecycle, workspace enforcement, project-bound keys, exports or tenant tables exist. Cross-tenant isolation, revocation and deletion have no implemented paths to test. Implement Phase 3 and verify that each role and key can access only its authorized records, including exports and subsequent background jobs. [API entry point](../apps/api/src/agentreplay_api/main.py) · [Phase plan](PHASES.md) |
| C2 | Critical | MVP recording and data integrity · Open | The source fixture supplies all displayed traces. The checkout has no SDK, ingestion endpoint, persisted event schema, or authenticated trace history. The sole application-schema table is `alembic_version`. Payload redaction, validation, retry idempotency, event ordering, transactional writes, retention and erasure cannot be verified. Implement the Phase 4 data path and prove those behaviors with real PostgreSQL and fictional test data. [Fixture](../apps/web/app/_lib/sample.ts) · [Product acceptance](PRD.md) |
| C3 | Critical | Inherited image advisories · Open | Trivy reported critical Debian package advisories in the cached API and web images and listed no fixed versions for those detected packages. No application exploitability was established. Rebuild on supported, patched bases or document a reviewed applicability decision for each remaining advisory before approving any release artifact. See image evidence below. |
| H1 | High | Strict replay and regression · Open | Synthetic playback made zero network requests during the tested interactions. There is no strict runner, supported adapter, bundle validator, fail-closed boundary matcher, egress control, or regression CLI. Before making strict replay claims, demonstrate zero live calls in the isolated runner, safe rejection of incomplete or mismatched fixtures, and a failing CI assertion on the buggy revision followed by a pass on the fixed revision. [Replay architecture](ARCHITECTURE.md) · [Product acceptance](PRD.md) |
| H2 | High | Hosted deployment and recovery · Open | Compose is local-only and binds API and web to loopback. The checkout has a foundation workflow and no release pipeline, production ingress, managed secret configuration, deployment health gate, or tested backup, restore and rollback procedure. Verify those controls with the intended deployment. The local Git checkout has no remote, so hosted CI remains unverified. [Compose](../compose.yaml) · [Foundation workflow](../.github/workflows/foundation.yml) |
| H3 | High | Preview credentials and database exposure · Remediated in configuration | Compose previously used committed fallback passwords for its three database logins and placed the web container on the same network as PostgreSQL. The new stack requires credentials, generates three independent values in a private `.env`, and gives the database network only to PostgreSQL, its migration job and the API. Existing volumes retain their role passwords. Owners of volumes initialized with the previous defaults need to rotate those credentials separately. The rendered configuration was verified. [Compose](../compose.yaml) · [Local setup](../README.md) |
| H4 | High | Image scan visibility · Remediated in tooling | `make scan` previously filtered out advisories with no available fix. It now scans all three images without that filter and fails on any high or critical result. Preview CI prints the full report and gates separately on fixable findings. The revised strict gate rejected the cached images. [Makefile](../Makefile) · [Foundation workflow](../.github/workflows/foundation.yml) |
| M1 | Medium | Readiness and migration coordination · Open | An isolated API process returned HTTP 200 from readiness before Alembic ran. `SELECT 1` proves connectivity. Compose separately sequences the one-shot migration, but the endpoint cannot signal schema compatibility. Connection and pool checkout timeouts are configured, and the probe has no explicit database statement deadline. Sequential migration retries passed. Concurrent migration execution remains unverified. Verify schema compatibility, bounded probes and coordinated migration execution before deploying replicated services. [API entry point](../apps/api/src/agentreplay_api/main.py) · [Engine configuration](../apps/api/src/agentreplay_api/database.py) |
| M2 | Medium | PostgreSQL role scope · Open for hosted or shared databases | Restricted grants worked in the application database. PostgreSQL's default `PUBLIC` grants also confer connection and temporary-table privileges on the maintenance database to both application logins. Use a dedicated database instance or verify and restrict cluster-wide grants for the hosted design. [Role bootstrap](../infrastructure/postgres/10-roles.sql) |
| M3 | Medium | Accessibility, responsive layouts and performance · Partially verified | Chromium passed the four viewport reflow cases, keyboard and reduced-motion checks, and axe in six route and viewport combinations. The scope excludes other browser engines, physical devices, screen readers and a full WCAG 2.2 AA review. The local lab run lacks throttling and field traffic. With a five-step fixture and health-only API, large traces, ingestion throughput and database query performance remain unmeasured. [Browser suite](../apps/web/tests/preview.spec.ts) · [Performance targets](PRD.md) |
| M4 | Medium | Build reproducibility · Open | Application dependencies are locked and GitHub Actions are pinned to SHAs. Dockerfiles use version tags for base images. There is no freshly verified release artifact with immutable base digests and published provenance. Retain the build evidence for the exact candidate that passes scans and the Compose smoke checks. [API Dockerfile](../apps/api/Dockerfile) · [Web Dockerfile](../apps/web/Dockerfile) · [Database Dockerfile](../infrastructure/postgres/Dockerfile) |
| L1 | Low | Preview copy and release naming · Open | The hero leads with “Record every agent execution” while the page and workspace identify the demo as synthetic. Keep the distinction prominent in public positioning. Keep the documented working name internal until the known name and package conflicts are resolved. The README now says the synthetic trace is bundled with the preview. [Landing page](../apps/web/app/%28site%29/page.tsx) · [Naming research](COMPETITORS.md) |

### Verification results

| Check | Actual result |
|---|---|
| `make check test` | Passed. Prettier, ESLint, Next.js route types and TypeScript, Ruff format and lint, and mypy passed. All 7 API tests passed. They cover health, response sanitization and configuration. |
| `npm --prefix apps/web run build` | Passed. Next.js 16.4.6 generated 19 static pages, including the topic, workspace and account-preview routes. |
| `npm --prefix apps/web run test:e2e` | 13 of 13 passed against the production build with Chromium. Coverage included routing and 404, disabled account forms, trace and timeline synchronization, search and empty filters, themes, hover and press, keyboard controls and axe. Reflow was checked at 375, 768, 1,024 and 1,440 px, with an additional 320 px case. |
| Render and replay boundary | Opened Replay Studio in the production build and inspected a 1,440 × 900 screenshot. Play, pause, jump to failure and output inspection worked. Chromium recorded zero requests during those interactions, zero external requests and zero uncaught page errors. The check covers recorded playback only. |
| PostgreSQL and live API | Booted an isolated PostgreSQL 17.12 cluster and applied the repository's role bootstrap SQL. Ran Alembic twice and confirmed revision `0001_baseline` and the expected runtime and migration role grants. Liveness stayed 200. Readiness went from 200 to a generic 503 during a database shutdown, then returned to 200 after restart without restarting the API. Queried OpenAPI and confirmed only `GET /health/live` and `GET /health/ready` are exposed as operations. |
| Credentials and network | Verified the generated `.env` has mode `0600`, holds three distinct values and is preserved on rerun. Compose rejected each missing password. Resolved configuration placed the web service on a separate network, kept PostgreSQL unpublished and bound both published ports to `127.0.0.1`. |
| Compose and Docker | `docker compose config --quiet` passed. `docker compose build --check` reported no Dockerfile warnings across three images. The managed VFS engine had about 103 MB free and the cached images ranged from 190 MB to 299 MB each. A fresh container build and full Compose smoke run were omitted under that storage limit. The isolated PostgreSQL and API test and the standalone web build provide separate runtime evidence. |
| Application dependency audits | `npm audit` reported zero known vulnerabilities. `uv audit --locked --preview-features audit-command` reported zero known vulnerabilities and zero adverse project statuses across 37 audited packages. These results cover the locked application packages at the time of the audit. |
| Local Web Vitals | One cold, unthrottled Chromium navigation over loopback at 1,440 × 900 reported FCP 268 ms, LCP 268 ms, INP 16 ms and CLS 0. A single lab sample does not establish field percentiles. |

No credentials appeared in the tested API health payloads or configuration errors. A pattern search of tracked source found no matches for common credential formats. The source review found no customer trace storage or provider calls in the current preview. Real-data confidentiality, secret handling and cross-tenant behavior remain unverified. The dependency manifests use the documented preview stack. No dependencies were added by this audit.

### Container scan evidence

Trivy 0.76.2 used its vulnerability database updated on 25 November 2026. Counts are package-advisory matches. The same advisory can affect more than one package. The cached images identify the artifacts scanned here. Current-source release images were unavailable.

| Cached image ID | Base | Critical | High | Matches with a listed fix |
|---|---|---:|---:|---:|
| API `4f54eee2c95b` | Debian 12.15 | 2 | 100 | 0 |
| Web `37e813a31702` | Debian 12.15 | 1 | 38 | 0 |
| PostgreSQL `3199a9081adb` | Alpine 3.24.4 | 0 | 0 | 0 |

Critical entries were `CVE-2025-7458` for `libsqlite3-0` on the API and `CVE-2023-45853` for `zlib1g` on the API and web. The scanner's findings require candidate-specific review of applicability and patched base options. `make scan` failed as expected on the detected findings. `make scan-report` displayed them and returned success. `make scan-fixable` passed with zero fixable matches. Those are three different commands with distinct exit policies.

### Release exit criteria

1. Complete Phases 3–6 and reproduce the PRD journey with persisted fictional traces, independent tenant and role tests, recorded-only replay with zero live calls, and a regression suite that proves both outcomes in hosted CI.
2. Build fresh release images and run the Compose smoke checks and strict image scan against those exact artifacts. Resolve the remaining high and critical advisories or record individually reviewed, time-bound applicability decisions.
3. Verify the intended production environment, secret isolation, TLS and browser security policy, backup and restore, retention and deletion, alerts and rollback. Complete browser and accessibility coverage, publish measured performance limits, and resolve public naming before approving launch.

The audit did not advance the implementation phase. [Phase plan](PHASES.md)
