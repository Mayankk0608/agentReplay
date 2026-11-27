import Link from "next/link";
import { RecordedRun } from "./recorded-run";
import "../projects.css";

export const metadata = { title: "Recorded execution" };

export default async function RunPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; run?: string; event?: string }>;
}) {
  const { project, run, event } = await searchParams;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (
    typeof project !== "string" ||
    typeof run !== "string" ||
    !uuid.test(project) ||
    !uuid.test(run)
  ) {
    return (
      <main className="workspace-main" id="main-content" tabIndex={-1}>
        <h1>Recording unavailable</h1>
        <Link href="/app/projects">Return to projects</Link>
      </main>
    );
  }
  return (
    <RecordedRun
      key={`${project}:${run}:${event ?? ""}`}
      project={project}
      runId={run}
      initialEvent={
        typeof event === "string" && uuid.test(event) ? event : undefined
      }
    />
  );
}
