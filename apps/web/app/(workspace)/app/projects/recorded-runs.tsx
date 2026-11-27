"use client";

import {
  ArrowDown,
  ArrowRight,
  Check,
  Circle,
  RefreshCw,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../../_lib/api";

export type RunInfo = {
  id: string;
  agent_name: string | null;
  agent_version: string | null;
  source_revision: string | null;
  environment: string | null;
  created_at: string;
  coverage: string;
  coverage_reason: string | null;
  outcome: string | null;
  duration_ms: number | null;
  event_count: number;
};

export function runOutcome(run: RunInfo) {
  if (run.outcome === "error") return "Failed";
  if (run.outcome === "ok") return "Succeeded";
  if (run.outcome === "warning") return "Warning";
  return "Outcome unavailable";
}

type RunPage = { runs: RunInfo[]; cursor: string | null };

export function RecordedRuns({
  project,
  onRefresh,
}: {
  project: string;
  onRefresh: () => void;
}) {
  const [result, setResult] = useState<RunPage>();
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState("");
  const [environment, setEnvironment] = useState("");
  const [order, setOrder] = useState("newest");
  const filtered = Boolean(query || outcome || environment);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [cursor, setCursor] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const filters = new URLSearchParams({
        query,
        outcome,
        cursor,
        environment,
        order,
      });
      void api<RunPage>(`/projects/${project}/runs?${filters}`, {
        signal: controller.signal,
      })
        .then((page) => {
          if (controller.signal.aborted) return;
          setResult(page);
          setBusy(false);
        })
        .catch((failure: Error) => {
          if (controller.signal.aborted) return;
          setError(failure.message);
          setBusy(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [project, query, outcome, cursor, refresh, environment, order]);

  function changeFilter(change: () => void) {
    setBusy(true);
    setError("");
    setCursor("");
    change();
  }

  return (
    <section
      className="projects-subsection history-section"
      id="execution-history"
      aria-labelledby="history-heading"
    >
      <div className="projects-heading recorded-history-heading">
        <div>
          <h2 id="history-heading">Execution history</h2>
          <p>
            Search your recorded runs or filter to the failures you want to
            inspect.
          </p>
        </div>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            setRefresh(refresh + 1);
            onRefresh();
          }}
        >
          <RefreshCw size={14} aria-hidden="true" /> Refresh
        </button>
      </div>
      <div className="history-filters">
        <label>
          Search runs
          <input
            type="search"
            maxLength={80}
            placeholder="Agent name or full run ID"
            value={query}
            onChange={(event) =>
              changeFilter(() => setQuery(event.target.value))
            }
          />
        </label>
        <label>
          Outcome
          <select
            value={outcome}
            onChange={(event) =>
              changeFilter(() => setOutcome(event.target.value))
            }
          >
            <option value="">All outcomes</option>
            <option value="ok">Succeeded</option>
            <option value="error">Failed</option>
            <option value="warning">Warning</option>
          </select>
        </label>
        <label>
          Environment
          <input
            type="search"
            maxLength={40}
            placeholder="All environments"
            value={environment}
            onChange={(event) =>
              changeFilter(() => setEnvironment(event.target.value))
            }
          />
        </label>
        <label>
          Order
          <select
            value={order}
            onChange={(event) =>
              changeFilter(() => setOrder(event.target.value))
            }
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      {filtered && (
        <button
          type="button"
          className="text-link history-clear"
          onClick={() =>
            changeFilter(() => {
              setQuery("");
              setOutcome("");
              setEnvironment("");
            })
          }
        >
          Clear filters
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {(!result || busy) && !error && <p role="status">Loading recordings…</p>}
      {result &&
        !busy &&
        !error &&
        (result.runs.length ? (
          <div
            className="recordings-table-wrap"
            tabIndex={0}
            aria-label="Execution history table"
          >
            <table className="recordings-table">
              <thead>
                <tr>
                  <th scope="col">Run</th>
                  <th scope="col">Outcome</th>
                  <th scope="col">Coverage</th>
                  <th scope="col">Duration</th>
                  <th scope="col" className="history-recorded">
                    Recorded{" "}
                    <ArrowDown
                      size={12}
                      aria-hidden="true"
                      className={order === "oldest" ? "history-sort-asc" : ""}
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.runs.map((run) => (
                  <tr key={run.id}>
                    <td>
                      <Link
                        href={`/app/projects/run?project=${project}&run=${run.id}`}
                      >
                        {run.agent_name ?? "Provisional run"}{" "}
                        <code>{run.id.slice(0, 8)}</code>
                      </Link>
                      <small>
                        {[run.agent_version, run.environment]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </td>
                    <td>
                      <RunStatus run={run} />
                    </td>
                    <td className="history-coverage">{run.coverage}</td>
                    <td>
                      {run.duration_ms === null
                        ? "Unavailable"
                        : `${run.duration_ms} ms`}
                    </td>
                    <td className="history-recorded">
                      <time dateTime={run.created_at}>
                        {run.created_at.slice(0, 16).replace("T", " ")} UTC
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status">
            {filtered
              ? "No recordings match these filters."
              : "No recorded runs yet. Record an execution with the Python SDK to see it here."}
          </p>
        ))}
      {cursor && (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setBusy(true);
            setCursor("");
          }}
        >
          First page
        </button>
      )}
      {result?.cursor && (
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setCursor(result.cursor!);
          }}
        >
          Next page <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

function RunStatus({ run }: { run: RunInfo }) {
  const Icon =
    run.outcome === "error"
      ? X
      : run.outcome === "ok"
        ? Check
        : run.outcome === "warning"
          ? TriangleAlert
          : Circle;
  return (
    <span className="history-outcome">
      <Icon size={14} aria-hidden="true" />
      {runOutcome(run)}
    </span>
  );
}
