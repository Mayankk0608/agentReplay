import { TraceDemo } from "../../../_components/trace-demo";
import { sampleRun } from "../../../_lib/sample";

export const metadata = { title: "Replay Studio" };

export default function ReplayPage() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace-main">
      <header className="workspace-heading">
        <p>Example workspace / {sampleRun.project}</p>
        <h1>Replay Studio</h1>
        <p>
          Inspect the sample trace and follow the decision to its recorded
          evidence.
        </p>
      </header>
      <TraceDemo />
    </main>
  );
}
