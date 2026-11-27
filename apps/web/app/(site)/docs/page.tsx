import Link from "next/link";
import { publicMetadata } from "../../_lib/metadata";

export const metadata = publicMetadata(
  "Documentation",
  "Open the local sample, inspect the recorded event timeline and understand the execution modes.",
  "/docs",
);

const sections = [
  { id: "open-the-demo", title: "Open the demo" },
  { id: "inspect-a-step", title: "Inspect a step" },
  { id: "execution-modes", title: "Execution modes" },
  { id: "recording-sdk", title: "Record with the SDK" },
  { id: "strict-replay", title: "Run strict replay" },
  { id: "run-locally", title: "Run locally" },
];

export default function Documentation() {
  return (
    <main id="main-content" tabIndex={-1} className="site-width topic-page">
      <header className="inner-hero">
        <h1>Documentation</h1>
        <p>
          Follow a recorded refund decision through the AgentReplay preview.
        </p>
      </header>
      <div className="documentation-layout">
        <nav aria-label="On this page">
          <p>On this page</p>
          {sections.map(({ id, title }) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
        </nav>
        <div className="topic-sections">
          <section id="open-the-demo">
            <h2>Open the demo</h2>
            <p>
              Open the <Link href="/app">sample workspace</Link> and choose
              Execution Traces. Run <code>run_8f3a21</code> contains fictional
              data and a failed refund eligibility decision.
            </p>
          </section>
          <section id="inspect-a-step">
            <h2>Inspect a step</h2>
            <p>
              Select a row, graph node or timeline step to update the inspector.
              Compare <strong>Read refund policy</strong> with{" "}
              <strong>Evaluate eligibility</strong>. The policy allowed 30 days,
              and the order was 45 days old.
            </p>
          </section>
          <section id="execution-modes">
            <h2>Execution modes</h2>
            <p>
              Recorded playback presents stored events without running an agent.
              Strict replay runs explicitly supported trusted Python locally
              against captured outcomes. Experimental and live execution are
              separate modes with different side-effect and cost boundaries.
            </p>
          </section>
          <section id="recording-sdk">
            <h2>Record with the SDK</h2>
            <p>
              Create a workspace, project and ingestion key in{" "}
              <Link href="/app/projects">Projects</Link>. Keep the key in an
              environment variable. Set the API origin and project ID, then run
              the fictional sample from the repository root.
            </p>
            <pre>
              <code>{`PYTHONPATH=packages/sdk/src python examples/refund_agent.py --revision buggy`}</code>
            </pre>
            <p>
              Capture defaults to metadata. To capture arguments and results,
              supply an explicit field allowlist. Keep customer credentials and
              real payment inputs out of test fixtures.
            </p>
          </section>
          <section id="strict-replay">
            <h2>Run strict replay</h2>
            <p>
              Open an eligible recording in Projects and download its replay
              bundle. Install the local SDK and CLI from the repository or set
              their source paths. The runner supports trusted sequential Python
              on Linux with libseccomp.
            </p>
            <pre>
              <code>{`PYTHONPATH=packages/sdk/src:packages/cli/src python -m agentreplay_cli replay \
  --bundle replay.json --agent examples/refund_agent.py`}</code>
            </pre>
            <p>
              Strict replay matches recorded calls in order, substitutes inert
              results and stops on mismatches. It denies new filesystem, network
              and subprocess access and makes no live tool calls.
            </p>
          </section>
          <section id="run-locally">
            <h2>Run locally</h2>
            <p>
              From the AgentReplay repository root, start the web service using
              Node 24 and npm.
            </p>
            <pre>
              <code>
                npm --prefix apps/web ci{"\n"}npm --prefix apps/web run dev
              </code>
            </pre>
            <p>
              Open <code>http://localhost:3000</code>. The sample workspace
              requires no account or provider key.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
