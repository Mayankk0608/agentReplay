# AgentReplay competitive landscape

**Research date:** 25 November 2026 · **Method:** Vendor documentation, maintained repositories and package registry listings

The observations below describe documented capabilities. Availability by plan and operational behavior need hands-on verification. No market size, adoption, performance or pricing claims are inferred.

| Product or project | Documented capability and relevance |
|---|---|
| AgentReplay by Ai Agents Solutions | Its site and repository present local desktop tracing, evaluation and debugging for agents and coding tools. The existing product uses both the name AgentReplay and the Python distribution `agentreplay`. This is a direct name and category collision. [Product](https://agentreplay.dev/) · [Maintainer repository](https://github.com/agentreplay/agentreplay) · [PyPI](https://pypi.org/project/agentreplay/) |
| Halley Labs AgentReplay | Its repository describes a trace protocol and harness for replaying, comparing and gating changes using a recorded production failure. The proposed workflow and name overlap with this project. [Maintainer repository](https://github.com/halleylabs/agentreplay) |
| LangSmith and LangGraph | LangSmith documents tracing and observability. LangGraph time travel supports replay and forking from checkpoints. Its guide describes re-execution of nodes and any external calls after the selected checkpoint. [LangSmith observability](https://docs.langchain.com/langsmith/observability) · [LangGraph time travel](https://docs.langchain.com/oss/python/langgraph/use-time-travel) |
| Langfuse | Documents observability and tracing, a prompt playground that can load a traced generation, and dataset experiments for structured regression testing of prompt and model variants. [Docs](https://langfuse.com/docs) · [Playground](https://langfuse.com/docs/prompt-management/features/playground) |
| Arize Phoenix | Documents OpenTelemetry-based tracing, evaluations, datasets/experiments and Playground replay of traced LLM calls. [Product docs](https://arize.com/docs/phoenix/) · [Maintainer repository](https://github.com/Arize-ai/phoenix) |
| AgentOps | Documents agent monitoring, cost tracking, step-by-step execution graphs and replay analytics. Its product site advertises agent run replay. The meaning and isolation properties of its replay would need a hands-on test. [Product](https://www.agentops.ai/) · [Maintainer repository](https://github.com/AgentOps-AI/agentops) |
| Braintrust | Documents traces, datasets, experiments and production monitoring. Its GitHub Actions guide shows evaluation thresholds as a CI quality gate, including workflows sourced from production traces. [Docs](https://www.braintrust.dev/docs) · [CI guide](https://www.braintrust.dev/articles/llm-eval-pipeline-github-actions) |
| Temporal | An adjacent workflow platform. It documents replay from event history and persistence of activity results. It is a reference for replay contracts and determinism checks. [Workflow execution](https://docs.temporal.io/workflow-execution) · [Local activities](https://github.com/temporalio/documentation/blob/main/docs/encyclopedia/activities/local-activity.mdx) |

## Positioning hypotheses to test

- A recorded failure can move through trace inspection, evidence review, trusted offline reproduction and a reviewed CI assertion with consistent provenance and terminology. Measure time to find evidence and time to produce a working gate using the same task across evaluated workflows.
- A narrow fail-closed contract can make strict replay predictable for supported Python agents. Compare its fixture and mismatch experience to replay tools on one representative case. Test a missing response, changed arguments, unavailable network and a candidate revision with changed decision logic.
- Captured data policy and replay eligibility can be explained in the same interface. Ask developers to identify which values were omitted and whether they can safely export a fixture. Test whether they can explain the difference between playback and strict replay after using the UI.

These are product hypotheses. Similar workflows are already documented and differentiation remains unverified.

## Naming decision

Use **AgentReplay** only as an internal working name. Exact and near names exist in the same market, and the exact Python distribution already exists. Obtain a separate public name decision and check trademarks, domains, repositories, package registries and CLI identifiers before releasing an SDK, public website or other branded assets. A web collision check establishes practical confusion risk. Trademark clearance and jurisdiction coverage remain open.
