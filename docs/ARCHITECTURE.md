# AgentReplay architecture

**Status:** Local MVP implementation and planned hosted architecture · **Date:** 25 November 2026

## Service and trust boundaries

Use a modular monolith for the SaaS control plane, a separate web application and a developer-operated runner. PostgreSQL is authoritative for users, tenant data, trace events, job state and results. Introduce Redis and Celery when durable diagnostics and retention jobs need a worker. The worker executes first-party tasks with bounded access. Customer code runs in the developer's trusted environment for strict replay.

```mermaid
flowchart LR
    Browser["Browser"] -->|"Same origin HTTPS"| Web["Next.js public site and app"]
    Web -->|"Proxy /api/v1"| API["FastAPI control plane"]
    SDK["Python SDK inside customer agent"] -->|"Scoped HTTPS ingestion"| API
    API -->|"OIDC authorization code + PKCE"| IDP["Identity provider"]
    API --> PG[("PostgreSQL")]
    API -->|"Transactional outbox"| PG
    Relay["Outbox dispatcher"] --> PG
    Relay --> Redis[("Redis job broker")]
    Redis --> Worker["Celery first-party worker"]
    Worker --> PG
    Worker -. "Explicitly enabled sanitized data" .-> Model["Optional diagnostic model"]
    API -->|"Authorized bundle export"| Client["Developer or CI fixture preparation"]
    Client -->|"Local fixture"| Runner["Local runner with network denied"]
```

| Boundary | Responsibility |
|---|---|
| `apps/web` | Next.js App Router, strict TypeScript and React. Public rendering and SEO, accessible app shell, trace exploration, API client, same-origin API proxy and responsive Replay Studio. Keep browser visuals and client state separate from domain authority. |
| `apps/api` | FastAPI, Pydantic, SQLAlchemy and Alembic. Modules for identity, tenancy, projects, keys, ingestion, runs, diagnostics, fixtures, regressions and audit. Validate and authorize every request. Derive tenant context before accessing data. |
| `packages/sdk` | Python instrumentation, explicit content policy, normalized spans, bounded uploader, documented provider adapter and optional LangGraph adapter. Shared data models or generated schemas keep the SDK contract versioned. |
| `packages/cli` | Local entrypoint, replay and regression runner, fixture validation and CI reporting. No runtime access to the SaaS during strict execution. |
| `services/worker` | First-party diagnostics, aggregation as needed and retention. Separate identity, bounded retries and resource limits. Queue tenant-scoped IDs and job metadata. |
| `examples` and `tests` | Fictional refund scenario and success/failure fixtures. Integration tests use real service boundaries. Example tools have no production credentials or refund access. |

Place shared UI code in `packages/ui` only when it has multiple consumers. Add infrastructure, scripts and example directories as their work begins. Pair React Flow with a navigable event list, TanStack Query with scoped query keys and TanStack Table with server pagination. Use Tailwind, customized shadcn/ui and Radix, Lucide, Motion, next-themes, cmdk, React Hook Form, Zod and Sonner where their corresponding interfaces need them. Lazy-load Monaco and use TanStack Virtual or Recharts only on measured routes that benefit. Zustand is available when selection and playback need shared client state beyond component state. Pin compatible runtime and dependency versions in Phase 1 and commit lockfiles when dependencies are introduced.

## Phase 1 foundation

Compose runs Next.js, FastAPI and PostgreSQL 17. A one-shot Alembic job applies the baseline before the API starts. The initial revision tracks migration state. Domain tables enter with their assigned phases. The migration login can create objects in the application schema. The runtime login has only connection and schema usage privileges in the application database. The web service and PostgreSQL use separate Compose networks, and a new local stack requires separately generated database credentials. API liveness is independent of PostgreSQL, and readiness runs a database probe with a minimal response.

## Phase 2 web preview

Next.js statically renders the public, account-preview and sample workspace routes. The recording is a typed source fixture shared by the landing demo, trace list, inspector and documentation. Browser interactions select and display fixture events. They need no FastAPI route, database state or external service. A pre-paint script reads the saved theme choice and CSS resolves route and fixed-surface defaults.

## Local MVP implementation

Phases 3–6 add a Keycloak authorization-code flow with PKCE and Mailpit email verification. Next.js forwards same-origin API requests. PostgreSQL holds sessions, workspace policy, execution traces and derived records. The recorder and CLI are repository-local Python packages. The CLI runs a developer-selected trusted source file in a separate Linux interpreter with a bounded syscall allowlist and substitutes captured outcomes.

The local deterministic diagnostics rules run synchronously within a bounded transaction. Saved findings and regression approvals cascade with the scoped run. The retention command is an operator-invoked bounded job. Worker services, production identity topology and hosted operations remain gated on release requirements.

## Identity, tenant scope and keys

- Use maintained OIDC and credential tooling. Initial candidate is a self-hostable OIDC provider, such as Keycloak, with a local email test sink when Phase 3 starts. The provider owns credentials, verification and recovery. FastAPI validates issuer, audience, signature, expiry, state, nonce and PKCE as applicable and maps provider issuer and subject to a stable user UUID. Use an opaque server-side session with a host-only secure HTTP-only cookie, SameSite policy, expiry and rotation. Use CSRF tokens and origin validation for state-changing browser requests. TLS terminates at the trusted ingress. Revoke session and provider access as applicable on logout and account deletion.
- A user may belong to multiple workspaces. The workspace is the authorization boundary. An organization is the optional management parent and does not grant project access by itself. Workspace owner/admin manage projects and keys. Member may inspect, export and author regression tests where granted. Viewer has read access only. A revoked membership loses access on the next authorization check. Role and resource policy is shared across routes, exports and worker lookups. Ownership transfer precedes deletion when a user is sole workspace owner.
- An SDK ingestion key is bound to one workspace/project, with `trace:write` only. Use a public key identifier plus a cryptographically random secret. Store a keyed digest and version, compare in constant time, show the full value at creation, and support expiration, rotation and revocation. Use masked key display, server-verified scope and rate limits. A read/export still needs an authorized human session for the MVP.
- Use restrictive CORS. Use the proxy for browser requests and a bearer key for SDK requests. Constrain service identities and use composite tenant FKs to prevent cross-tenant relationships. RLS may be evaluated as defense in depth after testing connection-pool tenant context. Every business query and background job still carries explicit tenant scope.

## PostgreSQL data model

Use UUID primary IDs, UTC timezone-aware timestamps, versioned migrations and transactions for atomic writes. Include `workspace_id` on tenant data, with composite foreign keys such as `(workspace_id, project_id)` and `(workspace_id, run_id)`. Scope mutable relationships as tightly as the resource. Prohibit cross-run event relationships. Use enums or constrained status strings and bounded JSONB for structured input, output, errors, configuration and metadata. Add indexes from query plans.

| Phase | Entities and constraints |
|---|---|
| 1, 3 | `users` unique by issuer and subject, `sessions` with expiry and digest, `organizations`, `workspaces`, `memberships` unique by workspace/user, `projects` unique by workspace/slug, `api_keys` with unique public ID, and `audit_logs` for scoped security events. Create only the tables the active phase uses. |
| 4 | `agents` unique by project/name, `agent_versions` by agent/version identity, `runs` with project, agent version, environment, source, outcome and coverage states, `execution_events` uniquely keyed by run/event ID and run/sequence, `checkpoints` keyed by source event, `usage_records` for available per-event tokens and price version. |
| 5 | `replay_jobs` reserved for later persisted replay metadata if needed. The MVP runner and results are local. A run's projected graph and playback use stored trace data. |
| 6 | `diagnostic_findings` keyed by analyzer/version and evidence, `evaluations` with criterion, result and evidence, `regression_suites`, `regression_tests` with revision and fixture digest, `test_results` for ingested summaries if enabled, and a transactional `job_outbox` for durable work. |
| 8 | `execution_branches` references a source run and checkpoint. Experimental or live outputs have their own runs, modes, usage and costs. Large artifacts may use scoped object storage. |

Index run lists by `(workspace_id, project_id, created_at DESC, id DESC)` and add status/environment indexes after measuring filters. Index events by tenant/run/sequence and parent lookups. Index expiry for keys, sessions and runs. Cache and query keys include tenant scope. Token and cost records preserve unknown values and the cost basis. Keep events logically append-only. Use narrow authorized erasure and retention paths, and propagate deletion to derived data, replay exports in managed storage and jobs. Evict revoked/deleted objects from caches. Audits record who, what, when and scoped IDs without trace content. Document retention, backup expiry and restore-time deletion for the eventual deployment. A 30-day trace retention default is a planning proposal, pending policy review. Downloaded bundles are under the recipient's control.

## Versioned API

Serve JSON at `/api/v1` with OpenAPI, stable operation IDs, validated request/response schemas and a structured error body with a code, safe message and request ID. Validate identifiers, resource ownership, content type, schema version, count, body size, nested JSON depth and cursor scope. Use `404` for absent/out-of-scope resources where it avoids disclosing existence. Use `409` for identity conflicts and state mismatches, `413` for oversized batches, `422` for schema violations and `429` with retry guidance. Session auth and role checks apply unless specified.

| Operation | Representative path and behavior |
|---|---|
| Health | `GET /health/live` and `GET /health/ready` outside the versioned API. Return only safe status. |
| Identity | OIDC start/callback behind the same origin. `GET /api/v1/me`, `POST /api/v1/auth/logout`, profile and authorized deletion operations. Recover and verify through provider flows. |
| Workspaces/projects | `GET/POST /api/v1/workspaces`, `GET/POST /api/v1/workspaces/{workspace_id}/projects`, and project-specific read/update/delete. Use a tenant-scoped project lookup as the entry point for shorter project URLs. |
| Keys | `GET/POST /api/v1/projects/{project_id}/keys` and `DELETE /api/v1/projects/{project_id}/keys/{key_id}`. SDK key validation uses `POST /api/v1/projects/{project_id}/ingestion:check`. |
| Events | `POST /api/v1/projects/{project_id}/runs/{run_id}/events:batch`. Ingestion bearer only. Accept bounded batches, including retry and out-of-order delivery. Return accepted/duplicate counts and coverage state after commit. |
| Trace read | `GET /api/v1/projects/{project_id}/runs`, then `GET .../runs/{run_id}`, `GET .../runs/{run_id}/events` and `GET .../runs/{run_id}/events/{event_id}`. Fetch payloads on demand. Allow bounded filters and sort keys. Cursor pagination uses a stable sort key with ID tie-breaker and an opaque, integrity-protected cursor bound to scope and filters. Sorts on mutable fields use best-effort pagination under concurrent updates. |
| Export | `GET /api/v1/projects/{project_id}/runs/{run_id}/export` and `GET .../runs/{run_id}/replay-bundle`. Require an export permission, show provenance and omissions, audit, and use private no-store responses. Bundle export requires a strict-eligible run. |
| Findings/regression | `GET .../runs/{run_id}/findings`, `POST .../runs/{run_id}/diagnostics` using a job ID when asynchronous, and project-scoped suite/case endpoints. Suite authors approve typed assertions and version the fixture. |

## Event contract and ingest semantics

The SDK allocates IDs and monotonically increasing sequences at event start. Each attempt has one run ID and one logical sequencing scope for version 1. A span arrives as a single immutable event when its outcome is available. Treat a batch preceding the start event as a provisional run under the authenticated project. Resolve agent and source metadata on the validated start event. A canceled or crashed process may leave gaps. Parent event IDs reference smaller sequences in the same run. Times express display time and elapsed duration, while sequence defines replay order. Ingest validates parent consistency when both events are present, then checks references when determining coverage. Missing parents may appear as unresolved nodes in partial traces.

The batch envelope has `schema_version` and an `events` array. Event fields include `event_id`, `parent_event_id`, `sequence`, `type`, `name`, `occurred_at`, `duration_ms`, `status` and versioned type-specific `data`. Run metadata in `run.started` includes agent and version, environment, model config and git SHA when known. Event types include `run.started`, `function`, `model.call`, `tool.call`, `retrieval`, `checkpoint`, `error` and `run.finished`. Use OpenTelemetry-compatible hierarchy, timestamp, duration and trace context concepts, with an explicit mapping for format differences. Version 1 ingests its own schema.

```json
{
  "schema_version": 1,
  "events": [
    {
      "event_id": "63235d8b-b8b2-4fde-9a0d-943b8263c507",
      "parent_event_id": "b6a08a73-0b48-4aef-a919-dd519f1ef756",
      "sequence": 2,
      "type": "tool.call",
      "name": "lookup_refund_policy",
      "occurred_at": "2026-11-25T10:00:00Z",
      "duration_ms": 14,
      "status": "ok",
      "data": {
        "boundary_index": 1,
        "call_site": "refund.policy",
        "adapter_version": 1,
        "arguments": {"region": "demo"},
        "result": {"window_days": 30},
        "payload_state": "captured"
      }
    }
  ]
}
```

1. Authenticate and derive scope before looking up the run. Enforce request limits before persistence. Initial tuning proposals are 100 events and 512 KiB per batch, with bounded run size and per-field caps. Failed validation writes none of the batch.
2. Revalidate project/key and non-deleted run state within the write transaction and serialize per run on its row. An exact retried event ID/content is a no-op. A reused event ID with different canonical content or a conflicting sequence is a whole-batch conflict. The key binds to the project. Run or event UUID reuse grants no cross-tenant access.
3. Start occupies sequence 0. The unique finish event occupies the final sequence and carries the application outcome and whether the SDK dropped events. Reject a finish below an accepted sequence and any new event above a known finish. A complete run has both markers, contiguous coverage and valid references. Accept consistent missing sequences while the run is unsealed. After seal, accept exact retries and reject additions. Age out stalled runs to partial using a configurable grace interval. Define an expired-write window and scoped tombstones for authorized deletion so delayed retries cannot silently recreate an erased run.
4. Keep execution outcome and recording completeness separate. Store a canonical coverage reason for dropped data, unresolved parents, malformed terminal state, size/retention limits or a timeout. A complete trace may still be ineligible for strict replay due to incomplete boundary payloads or an unsupported adapter. Use partial traces for inspection.
5. Record metadata by default. Allowlist payload fields per integration and apply SDK-side secret and PII redaction before enqueue. Enforce size and field policy server-side. Persist an explicit payload state such as omitted, redacted, truncated or captured. Suppress hidden reasoning claims and exclude headers, secrets and unsafe error objects. SDK buffering and retries are bounded with backoff and jitter. Emit safe counters for dropped events. Agent exceptions and results propagate unchanged by telemetry.

## Playback, strict replay and regression

| Mode | Inputs and effect |
|---|---|
| Recorded playback | Read immutable stored events and available checkpoints. The timeline uses sequence and observed timing. This mode runs no agent code or external tools. |
| Strict replay | Developer explicitly supplies a trusted agent revision and a validated fixture. Execute supported agent logic locally in a network-denied process or runtime, with no provider credentials, production sockets or writable host integrations. Supported calls are intercepted and satisfied from data. |
| Experimental execution | Later phase. Start a separately identified child run to explore modified prompts, models, tool results or inputs. Evaluate tool permissions and record newly incurred costs. |
| Live execution | Actual external agent runtime with its own permissions and side effects. Recording live telemetry does not give the SaaS the ability to run the customer agent. |

Bundle version, event/schema versions, SDK/adapter versions, source revision, safe run input, ordered calls, supported captured results/errors and integrity digest define the fixture. The digest detects unintended modification. Authorization and trusted fixture provenance are enforced independently. Keep sensitive trace bundles out of public artifacts and untrusted CI. Bundle IDs or selection metadata are safe to log after checking scope.

Run preflight checks schema, revision compatibility, safe complete coverage, adapter support and the local isolation profile. The initial replay support matrix is sequential, instrumented Python, one explicitly supported LLM method and explicit tool wrappers, with supported argument/result types and no streaming or parallel tool ordering until verified. Use a versioned canonical serializer over allowed typed fields. Compare ordered boundary index, call kind, logical call site, adapter/function identity, relevant arguments and relevant model configuration. Identical requests at different indices remain distinct. A redacted, omitted, truncated or unrepresentable matching field or required outcome makes strict replay unavailable. Avoid uploading hashes of low-entropy secrets to bypass redaction. Materialize previously captured supported results or typed recorded errors as inert data. No deserialization of executable objects.

A mismatch, missing result, unexpected boundary call, extra unused required call, timeout or unsupported action causes the runner to fail closed with a reason and event when available. The trusted-code restriction is essential. Python interceptors alone cannot prevent arbitrary system calls. Verify OS-level network denial and constrain mounted files, subprocesses, writable paths and resource usage. The MVP does not offer general code sandboxing or arbitrary checkpoint resume. Time, randomness, external state, concurrency, uninstrumented behavior and dependency drift limit repeatability. Use injected time or randomness for the supported fixture where needed. Review agent code and explicitly control allowed local side effects.

Historical replay checks the pinned revision and observed outcome. A regression test intentionally executes a candidate revision against the reviewed fixture while preserving boundary matching. Deterministic user-approved assertions cover selected tool, typed argument fields, forbidden tool invocation, required output fields, expected outcome, policy and latency. Boundary changes are a reported mismatch and require a reviewed fixture update or a separately maintained test case. Label wall-clock latency from a controlled test separately from production duration and from simulated boundary duration. The CLI is planned as `agentreplay record`, `agentreplay replay --run-id RUN_ID` or a local bundle, and `agentreplay test --suite production-failures` subject to final naming. Separate authenticated export/setup from the offline run. Proposed exits are 0 pass, 1 failed required assertion, 2 invalid configuration/fixture and 3 unsafe, unsupported, incomplete or mismatched replay. A historically reproduced application failure can be a successful replay. Report the application outcome separately in machine-readable output.

## Diagnostics, jobs and operations

- Run deterministic, versioned rules first. Cover tool choice and inputs, absent output, provider/model errors, retrieval failures, infrastructure/timeouts, repeated loops, policy and task-evaluation failure. A finding has category, severity, synopsis, evidence event IDs and verification state. Cap work by run size and accept unknown classifications. Separate rule evidence and suspected cause.
- Optional provider-independent LLM adapter receives only explicitly approved, minimized trace fields. Untrusted record content is treated as data. Use no agent tools, outbound scope limits, schema-constrained output and tenant-scoped validation of cited evidence IDs. Mark unsupported cause claims as hypotheses, surface failure states and avoid provider transfer until configured and authorized. Future ML requires labeled data, split/evaluation design and a documented baseline.
- Queue job intents in the same PostgreSQL transaction as the change that needs the work. Dispatch via a recoverable outbox. Expect at-least-once delivery, use scoped idempotency keys and constrain job state transitions. Workers recheck tenant/resource existence and configuration before reading data and again before publishing results. Use timeouts, bounded retry/backoff, failure states and progress for long work. PostgreSQL supports recovery if Redis is lost. Schedule retention and verify deletes.
- Docker Compose is the local baseline with web, API and PostgreSQL, then Redis, identity dependencies and worker as needed. The target startup command is `docker compose up --build`, with separate documented migration and seed tasks where appropriate. Use readiness checks, a migration task, seed command, environment documentation and scoped credentials. Use GitHub Actions for checks and the SDK regression example. Observe safe metrics, structured logs and operational traces via OpenTelemetry, adding Prometheus and Grafana when useful. Scan dependencies and images with Trivy or the selected equivalent. Use release-specific backups, HTTPS, secret management, recovery tests and deployment health gates before a hosted release.
- Measure slow query plans, payload sizes, queue lag, DB connections and request latency first. Use cursor pagination, bounded ingestion, lazy editor/graph loading and scoped caches. Evaluate object storage, pgvector, ClickHouse, infrastructure as code, Kubernetes and ArgoCD only after a demonstrated need. Future untrusted hosted execution requires a separate design review for isolation, restricted network and tool permissions, timeouts, resources, read-only filesystems and least privilege.
