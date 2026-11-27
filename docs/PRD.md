# AgentReplay product requirements

**Status:** Phase 0 specification · **Date:** 25 November 2026 · **Name:** Internal working name

## Vision and audience

**Debug the unpredictable.** AgentReplay is a developer tool for recording observable agent behavior, inspecting failures, reproducing supported execution paths and turning a failure into a regression test that can gate changes. The longer-term goal is a CI/CD-native reliability platform for AI agents.

An agent's behavior depends on prompt and model changes, tool and API responses, retrieval, memory, state transitions and infrastructure. A stack trace often lacks the sequence and context needed to explain a failure. AgentReplay preserves the evidence allowed by capture policy and shows where it can be used for inspection, strict replay or regression testing.

| Persona | Job to be done | Evidence of value |
|---|---|---|
| AI application engineer | Inspect an anomalous run and find the responsible tool call or decision | Opens the failure step and its recorded inputs, output and evidence |
| Platform or DevSecOps engineer | Turn a known failure into a repeatable release gate | CI returns a meaningful exit status and retains an actionable report |
| Team lead or incident responder | Assess project health and control who can inspect traces | Project trends and trace exports respect workspace authorization and retention |

## Developer journey

1. Register and verify email, create or join a workspace, create a project, select the Python integration and issue a project-scoped ingestion key.
2. Install the SDK, run the connection check and record the first execution. Connection validation and receipt of telemetry have distinct states.
3. Open Execution Traces, filter to a failed run and use Replay Studio to inspect its tree, graph, timeline and selected step.
4. Play the historical sequence, then export an authorized replay bundle for a supported complete run. Use the trusted local runner to reproduce the observed failure with recorded model and tool responses.
5. Review a finding tied to a trace event and approve a regression test that asserts the desired behavior. Check the candidate fix using the recorded boundary responses and inspect any mismatches.
6. Add the suite to CI. An assertion failure returns a failing job and identifies the associated test. Mark a merge or deployment as gated only when the required check is configured and demonstrably enforced.

## MVP scope and priorities

| Priority | Capability | Scope and acceptance |
|---|---|---|
| P0 | Identity, tenancy and onboarding | Registration, login/logout, verification, password recovery/reset, secure sessions and workspace/project authorization. An owner manages projects and creates or revokes an ingestion key. The key is displayed once. Settings support profile and account deletion with ownership rules. Auth and email errors are visible. |
| P0 | SDK and ingestion | Explicit Python function and tool instrumentation and one documented LLM adapter. Capture observable hierarchy, ordering, metadata, input/output per policy, checkpoints, error, duration and available usage. Accept bounded batches. Duplicate retries preserve one event. A telemetry outage leaves agent logic intact and surfaces coverage gaps. |
| P0 | Run history and inspection | Search/filter authorized traces, inspect run status and completeness, view and select available events, and download an authorized JSON export. Show payloads as omitted, redacted, truncated or unavailable as applicable. |
| P0 | Recorded playback and strict replay | Provide synchronized historical playback with zero agent execution. Re-run supported trusted code locally using recorded boundary outcomes with no live fallback. Reject unsupported, incomplete, mismatched or unsafe strict sessions with evidence and a distinct status. |
| P0 | Evidence and regression | Deterministic diagnostics with evidence links, developer-approved assertions, versioned test fixtures, a local CLI and a GitHub Actions example that executes the genuine suite. Distinguish reproduced domain failure, replay mismatch and assertion failure. |
| P0 | Safety and quality | Tenant isolation, explicit capture and retention, minimized secrets, deletion, scanning, accessible keyboard operation, responsive trace inspection and reproducible local development. See [RULES.md](RULES.md). |
| P1 | Product polish | Industrial Minimalism public site, clearly labeled synthetic demo, onboarding UX, overview with available measured metrics, project health, URL filters, richer search and Replay Studio controls. Publish pages and links as their functionality becomes available. |
| P1 | Integration and investigation | Conditional GitHub sign-in and one LangGraph adapter if compatible, additional diagnostics, export ergonomics and a separately enabled LLM diagnostic adapter. |
| P2 | Later capabilities | Experimental branches, model comparison, bookmarks, annotations, shared collaboration, expanded integrations, billing, enterprise controls, hosted execution, semantic retrieval and advanced ML or infrastructure. |

### Demonstration and end-to-end acceptance

Use fictional order identifiers and mocked model and data providers. A refund eligibility agent loads an order and reads the refund policy. The failing version misapplies the boundary or exception and returns eligible for an ineligible order. The successful run returns ineligible. A deterministic rule links the finding to the policy result and the incorrect decision.

| Step | Acceptance evidence |
|---|---|
| Record | The example emits a real event sequence through the SDK and ingestion API. Both runs are persisted and visible in the authorized project. A batch retry leaves row counts unchanged. |
| Investigate | The failure opens directly from the run history. Selecting an event synchronizes the tree, graph, inspector and timeline. The finding links to the exact policy and decision events. |
| Reproduce | Local strict replay of the historical revision returns the same ineligible-order misclassification using fixture data. Sentinel adapters observe zero live calls. Altering or removing a boundary response produces a mismatch with the affected step. |
| Verify fix | A developer approves an expected ineligible outcome and a forbidden refund action assertion. The candidate changes post-tool decision logic while preserving the recorded boundary calls. CI catches the buggy revision and passes the fixed revision. A candidate that changes a boundary request produces a replay mismatch and requires a reviewed fixture update. |
| Report | The CLI report has case identity, source revision, assertion results and replay status. The GitHub Actions example uploads the report and propagates the CLI status. All sample surfaces are labeled and no real refund, account or production system is involved. |

## Product objectives and measurement

These are proposed MVP pilot targets. Establish baselines during implementation with documented fixtures, hardware, browser, network and corpus.

| Metric | Proposed acceptance method |
|---|---|
| Time to first trace | From local service readiness through first persisted demo trace, median ≤10 minutes across five first-time developer walkthroughs. |
| Time to identify failure evidence | From run history to evidence link or affected event, median ≤2 minutes across five scripted walkthroughs. |
| Replay repeatability | Same observed decision across 20 strict replays of the pinned complete fixture. Zero live provider or tool calls. Each required missing and mismatch fixture fails with the expected code. |
| Regression gate | Both seeded revisions run on clean CI. Buggy revision fails the required assertion, fixed revision passes, and both produce machine-readable reports. |
| Ingestion and history | On a documented local benchmark, initial targets are p95 ≤500 ms for 100 small events per request and p95 ≤300 ms for the first 50 run summaries in a project with 10,000 runs. Measure retries, error rate and payload size alongside latency. |
| Accessibility and public performance | Target WCAG 2.2 AA with automated and manual checks. Public Core Web Vitals targets at p75 are LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. Use reproducible lab measurements until field traffic supports a p75 report. |

Report costs as estimates with a pricing version and currency. Show unknown metrics as unavailable. Base success rate on completed runs with a known outcome, show the denominator and report incomplete or active runs separately. Instrument operational counters without recording trace payloads.

## Release boundaries and open decisions

- Strict replay applies to a declared support matrix. Stored checkpoints support inspection in the MVP. Changing a model, prompt or tool result belongs to a later experimental mode.
- The first deliverable runs locally. Deployment, additional infrastructure, pricing, public legal pages and security claims depend on release decisions and review.
- Phase 1 should validate runtime and dependency compatibility. Identity provider configuration, transactional email, the final provider and framework support matrix, production retention and geography, backup erasure procedures, diagnostic data processing and a final brand remain to be confirmed before their affected release gates.
- The working name collides with existing developer tools and package identifiers. See [COMPETITORS.md](COMPETITORS.md).
