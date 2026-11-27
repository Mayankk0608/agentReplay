"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../../../_lib/api";
import { type RunInfo, runOutcome } from "../recorded-runs";
import { Diagnostics } from "./diagnostics";
import { Studio } from "./studio";

export type EventInfo = {
  event_id: string;
  parent_event_id: string | null;
  sequence: number;
  type: string;
  name: string;
  occurred_at: string;
  duration_ms: number;
  status: string;
  payload_state: string;
};

export type EventWithData = EventInfo & { data: Record<string, unknown> };

export function RecordedRun({
  project,
  runId,
  initialEvent,
}: {
  project: string;
  runId: string;
  initialEvent?: string;
}) {
  const [run, setRun] = useState<RunInfo>();
  const [events, setEvents] = useState<EventInfo[]>([]);
  const [selected, setSelected] = useState(initialEvent ?? "");
  const [detail, setDetail] = useState<EventWithData>();
  const [problem, setProblem] = useState("");
  const [inspectorError, setInspectorError] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [canExport, setCanExport] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [more, setMore] = useState(false);
  const [eligible, setEligible] = useState<{
    eligible: boolean;
    reason: string;
  }>();
  const [view, setView] = useState<"Details" | "Input" | "Output">("Details");
  const [copied, setCopied] = useState("");
  const base = `/projects/${project}/runs/${runId}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      api<RunInfo>(base, { signal }),
      api<EventInfo[]>(`${base}/events?limit=200`, { signal }),
      api<{ workspace_id: string }>(`/projects/${project}`, { signal }),
      api<{ id: string; role: string }[]>("/workspaces", { signal }),
    ])
      .then(([summary, rows, scope, workspaces]) => {
        if (signal.aborted) return;
        setRun(summary);
        setWorkspaceId(scope.workspace_id);
        setEvents(rows);
        setMore(rows.length < summary.event_count);
        setSelected((current) => current || rows[0]?.event_id || "");
        setCanExport(
          workspaces.some(
            (workspace) =>
              workspace.id === scope.workspace_id &&
              ["owner", "admin", "member"].includes(workspace.role),
          ),
        );
      })
      .catch((failure: Error) => {
        if (!signal.aborted) setProblem(failure.message);
      });
    return () => controller.abort();
  }, [base, project, refresh]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    void api<EventWithData>(`${base}/events/${selected}`, {
      signal: controller.signal,
    })
      .then((event) => {
        if (!controller.signal.aborted) setDetail(event);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setInspectorError(failure.message);
      });
    return () => controller.abort();
  }, [base, selected, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    void api<{ eligible: boolean; reason: string }>(
      `${base}/replay-eligibility`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) setEligible(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setEligible({
            eligible: false,
            reason: "Replay eligibility could not be checked.",
          });
      });
    return () => controller.abort();
  }, [base, refresh]);

  const selectEvent = useCallback(
    (id: string) => {
      if (id === selected) return;
      setSelected(id);
      setDetail(undefined);
      setInspectorError("");
      setCopied("");
    },
    [selected],
  );

  const displayed = detail
    ? view === "Input"
      ? (detail.data.arguments ?? detail.data.input)
      : view === "Output"
        ? (detail.data.result ?? detail.data.output)
        : detail.data
    : undefined;
  const serialized =
    displayed == null ? undefined : JSON.stringify(displayed, null, 2);

  async function loadMore() {
    setProblem("");
    try {
      const list = await api<EventInfo[]>(
        `${base}/events?limit=200&after=${events.at(-1)?.sequence ?? -1}`,
      );
      setEvents([...events, ...list]);
      setMore(
        list.length === 200 &&
          events.length + list.length < (run?.event_count ?? 0),
      );
    } catch (failure) {
      setProblem(
        failure instanceof Error
          ? failure.message
          : "Could not load more events.",
      );
    }
  }

  return (
    <main
      className="workspace-main projects-page"
      id="main-content"
      tabIndex={-1}
    >
      <Link
        href={
          workspaceId
            ? `/app/projects?workspace=${workspaceId}&project=${project}#execution-history`
            : "/app/projects"
        }
      >
        Back to projects
      </Link>
      <header className="projects-heading">
        <div>
          <h1>{run?.agent_name ?? "Recorded execution"}</h1>
          <p>
            {run
              ? `${runOutcome(run)} · ${run.event_count} events · ${run.coverage} coverage`
              : "Historical recording"}
          </p>
        </div>
        {run && canExport && (
          <a
            className="button button-secondary"
            href={`/api/v1${base}/export`}
            download
          >
            Export JSON
          </a>
        )}
      </header>
      {problem && (
        <p role="alert">
          {problem}{" "}
          <button
            className="text-link"
            onClick={() => {
              setProblem("");
              setRefresh(refresh + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {!run && !problem && <p role="status">Loading recording…</p>}
      {run && (
        <>
          {run.coverage_reason && (
            <p role="status">
              Coverage reason: {run.coverage_reason.replaceAll("_", " ")}.
            </p>
          )}
          <Studio
            runId={runId}
            events={events}
            selected={selected}
            onSelect={selectEvent}
            duration={run.duration_ms}
            more={
              more && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => void loadMore()}
                >
                  Load more events
                </button>
              )
            }
            inspector={
              <div className="inspector-content">
                <h2 id="event-heading">Step inspector</h2>
                {inspectorError && <p role="alert">{inspectorError}</p>}
                {selected && !detail && !inspectorError && (
                  <p role="status">Loading event details…</p>
                )}
                {detail && (
                  <>
                    <h3>{detail.name}</h3>
                    <p>
                      {detail.type} · Payload {detail.payload_state} ·{" "}
                      {detail.duration_ms} ms
                    </p>
                    <div
                      className="inspector-tabs"
                      role="group"
                      aria-label="Inspector views"
                    >
                      {(["Details", "Input", "Output"] as const).map((item) => (
                        <button
                          type="button"
                          key={item}
                          aria-pressed={view === item}
                          onClick={() => {
                            setView(item);
                            setCopied("");
                          }}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                    {serialized === undefined ? (
                      <p>Recorded data is unavailable for this view.</p>
                    ) : (
                      <>
                        <pre
                          tabIndex={0}
                          className="recorded-event-json"
                          aria-label={`Recorded ${view.toLowerCase()}`}
                        >
                          {serialized}
                        </pre>
                        <div className="stored-inspector-actions">
                          <button
                            className="text-link"
                            type="button"
                            onClick={() => {
                              void navigator.clipboard
                                .writeText(serialized)
                                .then(
                                  () => setCopied("Copied."),
                                  () => setCopied("Clipboard unavailable."),
                                );
                            }}
                          >
                            Copy {view.toLowerCase()}
                          </button>
                          <span role="status">{copied}</span>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            }
          />
          <section
            className="replay-preflight"
            aria-labelledby="strict-heading"
          >
            <h2 id="strict-heading">Strict replay</h2>
            <p>{eligible?.reason ?? "Checking recording eligibility…"}</p>
            {eligible?.eligible && (
              <a
                className="button button-secondary"
                href={`/api/v1${base}/replay-bundle`}
                download
              >
                Download replay bundle
              </a>
            )}
            <Link href="/docs#strict-replay">Run locally</Link>
          </section>
          <Diagnostics
            path={base}
            project={project}
            eligible={!!eligible?.eligible}
            canEdit={canExport}
            revision={run.source_revision}
            onSelect={(id) => {
              selectEvent(id);
              document
                .getElementById("event-heading")
                ?.scrollIntoView({ block: "nearest" });
            }}
          />
        </>
      )}
    </main>
  );
}
