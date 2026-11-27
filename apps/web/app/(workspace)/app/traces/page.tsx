import { TraceList } from "./trace-list";

export const metadata = { title: "Execution traces" };

export default function TracesPage() {
  return (
    <main id="main-content" tabIndex={-1} className="workspace-main">
      <header className="workspace-heading">
        <p>Example workspace</p>
        <h1>Execution Traces</h1>
        <p>Filter recorded runs in the synthetic refund eligibility project.</p>
      </header>
      <TraceList />
    </main>
  );
}
