# AgentReplay repository instructions

AgentReplay is the internal working name for a Python agent observability and reliability platform. Follow the active phase and approval gate in [PHASES.md](docs/PHASES.md). Wait for explicit authorization before starting a new phase.

## Project references

| Document | Use it for |
|---|---|
| [PRD.md](docs/PRD.md) | Product scope, personas, user journeys and acceptance criteria |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Service boundaries, API and event contracts, storage, replay and security |
| [DESIGN.md](docs/DESIGN.md) | Visual identity, tokens, interfaces, interaction and accessibility |
| [PHASES.md](docs/PHASES.md) | Phase gates, test requirements and deferred backlog |
| [RULES.md](docs/RULES.md) | Engineering, testing, privacy and release conventions |
| [MEMORY.md](docs/MEMORY.md) | Verified development history, decisions, limitations and open questions |
| [COMPETITORS.md](docs/COMPETITORS.md) | Sourced market research and working-name collision |

## Working in this repository

- Inspect the workspace, preserve existing changes and read the applicable phase and architecture sections before editing.
- Work in small, independently verifiable changes. Default to Next.js with strict TypeScript, a modular FastAPI service, PostgreSQL and a Python SDK and CLI. Introduce packages and services when a phase needs them.
- Keep authorization on the server. Scope data reads, writes, exports and jobs to the authorized workspace and project. Treat trace payloads as sensitive and potentially hostile. Keep them out of logs, analytics, URLs and error messages.
- Preserve the execution mode boundary. Recorded playback reads events. Strict replay runs trusted local code against recorded responses with external access denied. A mismatch stops execution without live fallback. Shared SaaS services never execute customer code in the MVP.
- Show actual functionality, label synthetic examples, and keep diagnostic hypotheses distinguishable from verified findings. Use the Obsidian, Porcelain and Cobalt design tokens and test keyboard access and reduced motion.
- Run the applicable checks and inspect rendered UI for visual changes. Update PHASES.md and MEMORY.md with observed results and unresolved issues. Record unexecuted checks as pending.
- Obtain explicit authorization before public release, paid infrastructure, external infrastructure changes or destructive operations. Keep the product name and package identifiers internal pending the release naming decision.
