# AgentReplay engineering rules

## Architecture and code

- Read [AGENTS.md](../AGENTS.md) and [PHASES.md](PHASES.md) before working. Keep phase changes small and preserve unrelated work. Record significant architectural changes, constraints and their verification in [MEMORY.md](MEMORY.md).
- Default to Next.js App Router and strict TypeScript, a modular Python FastAPI service, PostgreSQL and Alembic, one Python SDK and one CLI. Prefer stable typed boundaries and versioned schemas. Reuse server-side authorization, validation, serializer and replay logic where behavior is shared. Follow repository formatting once configured.
- Evaluate dependency compatibility, maintenance, license, necessity and security. Make runtime versions and lockfiles reproducible. Introduce capabilities and optional infrastructure by phase. Keep Redis out of the source-of-truth path.
- Model retry, partial failure and concurrency explicitly. Enforce uniqueness and scope in PostgreSQL and recheck authorization for jobs and exports. Put durable jobs in a transactional outbox when needed. Bound work, retry, payload, depth and resource limits. Validate migrations on representative existing data and clean databases.

## Security and privacy

| Area | Required control and verification |
|---|---|
| Identity | Maintained authentication, short-lived/rotated secure cookies, CSRF and origin policy, verification/recovery, logout and session revocation. Rate-limit sensitive paths, expiry and key endpoints. |
| Tenant data | Server-side workspace/project authorization in all requests and jobs. Parameterized ORM, validation, escaping/safe text rendering, restrictive CORS, least-privilege service roles and composite tenant FKs. Test cross-tenant identifiers, cursors, exports and worker jobs. |
| Keys and secrets | Scoped, revocable keys shown once, stored as keyed digests. Use TLS, documented secret management and placeholders in `.env.example`. Keep secrets out of code, fixtures, logs, traces and client config. Rotate credentials and test revocation. |
| Trace lifecycle | Redact by default before sending captured content, allowlist sensitive fields explicitly, validate server-side, display coverage and restrict exports. Apply retention and deletion across records, derived data, cache, jobs and managed storage. Minimize security audit records and verify backup/restore handling. |
| Replay | Shared SaaS services never run customer code. Recorded playback is data inspection. Strict mode executes trusted local agent code with isolated external access and no live fallback. Exercise fail-closed tests using sentinels. Review hosted isolation separately if proposed. |
| Diagnostics | Treat trace content as untrusted. Disable actions in inference, use minimized validated inputs, require explicit configuration to send data to a provider, and constrain and validate evidence and output. Identify hypotheses alongside verified facts. |
| Supply chain | Use pinned compatible dependencies, dependency and image scans, minimal CI permissions and trusted workflow inputs. Use zero production secrets for public or untrusted pull-request tests. Persist reports without trace payloads. |

Private authorization applies to direct trace URLs, payload projections and external share links. Create sanitized public sharing only as an explicit feature with its own review. Avoid sensitive values in analytics, ordinary logs, error output or public URLs. Keep pricing, legal, privacy and security claims accurate and reviewed. Public release, paid resources and external infrastructure changes require authorization.

## UI, accessibility and performance

- Follow [DESIGN.md](DESIGN.md) for tokens, original identity, type scale, neutral surfaces, Cobalt interaction states, motion and layouts. Provide keyboard focus and reduced-motion equivalents. Label demos and make mode, failure and coverage textual.
- Test empty, filtered empty, loading, retry, permission, offline and failure states where applicable. Provide actual valid destinations. Theme from first paint, keep route bundles focused, and measure responsiveness and Core Web Vitals.
- Use linting plus automated and manual accessibility validation, including keyboard interaction, zoom/reflow, visible focus and screen reader names. Claim compliance only when appropriately verified.

## Quality and documentation

| Check | Coverage |
|---|---|
| Formatting, lint and typing | Python formatter and linter with typing as configured, strict TypeScript, lint, lockfile and production build checks. |
| Pytest unit and service tests | Authentication, authorization, tenancy, project and key lifecycle, event validation, duplicate/conflicting/out-of-order handling, reconstruction, capture/redaction, migrations, replay matching/mismatches, no live execution, diagnostics and regression assertions. Use real PostgreSQL and HTTP where the boundary matters. |
| CLI and CI | Valid and invalid fixture, execution and assertion exit paths, machine-readable reports and failing/passing revisions in the real workflow. |
| Vitest and React Testing Library | Navigation, forms, loading/empty/error/retry states, theme, mode and synchronized selection behavior. |
| Playwright and axe | End-to-end journeys, 375/768/1,024/1,440 px, screenshots, keyboard and manual accessibility review. |
| Operational | Clean Compose bring-up, health, migrations, reproducible seed, backup/restore, dependency and image scans, and measured latency and reliability. |

Favor tests that exercise the actual failure and boundary. Use fictional refund fixtures with mocked external services for repeatability. Preserve failing tests while correcting the underlying defect. Record exact command outcomes and conditions, including unrun checks. Add docs for public APIs, SDK support, replay limitations, developer setup and operational behavior as they become real. Update the phase status and factual log before reporting completion.
