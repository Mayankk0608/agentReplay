import { ArrowUpRight, ListTree, X } from "lucide-react";
import Link from "next/link";
import { sampleRun } from "../../_lib/sample";

export const metadata = { title: "Workspace overview" };

export default function WorkspaceOverview() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace-main">
      <header className="workspace-heading">
        <p>Example workspace</p>
        <h1>Overview</h1>
        <p>
          Inspect recorded decisions for {sampleRun.project.toLowerCase()}. This
          workspace contains synthetic data.
        </p>
      </header>
      <section className="overview-section">
        <h2>Recent executions</h2>
        <div className="overview-run">
          <div className="overview-run-name">
            <ListTree size={19} aria-hidden="true" />
            <div>
              <strong>{sampleRun.project}</strong>
              <code>{sampleRun.id}</code>
            </div>
          </div>
          <span className="run-status">
            <X size={16} aria-hidden="true" /> Failed
          </span>
          <code>{sampleRun.duration} ms</code>
          <Link className="button button-secondary" href="/app/replay">
            Inspect run <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <Link className="text-link" href="/app/traces">
          View execution traces <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
