"use client";

import { ArrowRight, Circle, CircleCheck, Radio, X } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useEffect, useState } from "react";
import { api } from "../../../_lib/api";

type Activity = {
  window_days: number;
  total: number;
  failed: number;
  succeeded: number;
  warnings: number;
  timed_runs: number;
  average_duration_ms: number | null;
  last_recording_at: string | null;
  days: { date: string; total: number; failed: number }[];
};

const shortDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function dateLabel(date: string) {
  return shortDate.format(new Date(date));
}

export function ProjectActivity({
  project,
  revision,
  connection,
}: {
  project: string;
  revision: number;
  connection: "verified" | "pending" | undefined;
}) {
  const [windowDays, setWindowDays] = useState("7");
  const [result, setResult] = useState<Activity>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api<Activity>(`/projects/${project}/activity?days=${windowDays}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [project, revision, retry, windowDays]);

  const known = result ? result.succeeded + result.failed + result.warnings : 0;
  const peak = Math.max(1, ...(result?.days.map((day) => day.total) ?? []));
  const lastRecording = result?.last_recording_at;

  return (
    <section
      className="project-activity"
      id="project-overview"
      aria-labelledby="activity-heading"
    >
      <header className="activity-heading">
        <h3 id="activity-heading">Project activity</h3>
        <label className="activity-period">
          <span className="sr-only">Activity window</span>
          <select
            value={windowDays}
            onChange={(event) => {
              setWindowDays(event.target.value);
              setResult(undefined);
              setError("");
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </label>
      </header>
      {error && (
        <div className="activity-loading" role="alert">
          <p>{error}</p>
          <button
            className="text-link"
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Retry activity
          </button>
        </div>
      )}
      {!result && !error && (
        <p className="activity-loading" role="status">
          Loading activity…
        </p>
      )}
      {result && !error && (
        <>
          <dl className="activity-metrics">
            <div>
              <dt>Recorded runs</dt>
              <dd>{result.total.toLocaleString()}</dd>
            </div>
            <div>
              <dt>
                <X size={13} aria-hidden="true" /> Failed
              </dt>
              <dd>{result.failed.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Success rate</dt>
              <dd>
                {known
                  ? `${Math.round((result.succeeded / known) * 100)}%`
                  : "—"}
              </dd>
              <dd className="activity-meta">
                {known
                  ? `${result.succeeded} of ${known} with known outcomes`
                  : "No known outcomes"}
              </dd>
            </div>
            <div>
              <dt>Average duration</dt>
              <dd>
                {result.average_duration_ms === null ? (
                  "—"
                ) : (
                  <>
                    {result.average_duration_ms.toLocaleString()}{" "}
                    <span>ms</span>
                  </>
                )}
              </dd>
              <dd className="activity-meta">
                {result.timed_runs
                  ? `${result.timed_runs} timed runs`
                  : "No timing captured"}
              </dd>
            </div>
          </dl>
          {!!result.total && (
            <figure className="activity-chart">
              <figcaption>
                Daily runs{" "}
                <span>
                  UTC · {result.failed.toLocaleString()} failed in this period
                </span>
              </figcaption>
              <ol className="activity-bars" aria-hidden="true">
                {result.days.map((day) => (
                  <li
                    key={day.date}
                    title={`${dateLabel(day.date)} · ${day.total} recorded · ${day.failed} failed`}
                  >
                    <span
                      className="activity-bar"
                      style={
                        {
                          "--activity-total": `${(day.total / peak) * 100}%`,
                          "--activity-failed": `${day.total ? (day.failed / day.total) * 100 : 0}%`,
                        } as CSSProperties
                      }
                    >
                      <span />
                    </span>
                  </li>
                ))}
              </ol>
              <div className="activity-axis" aria-hidden="true">
                <span>{dateLabel(result.days[0].date)}</span>
                <span>
                  {dateLabel(result.days[result.days.length - 1].date)}
                </span>
              </div>
              <details className="activity-breakdown">
                <summary>Daily counts</summary>
                <table className="recordings-table">
                  <thead>
                    <tr>
                      <th scope="col">UTC date</th>
                      <th scope="col">Recorded</th>
                      <th scope="col">Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.days.map((day) => (
                      <tr key={day.date}>
                        <th scope="row">{dateLabel(day.date)}</th>
                        <td>{day.total}</td>
                        <td>{day.failed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </figure>
          )}
          {!result.total && (
            <p className="activity-empty">No runs recorded in this period.</p>
          )}
          <div className="activity-connection">
            <span>
              <Radio size={15} aria-hidden="true" /> Recording setup
            </span>
            {connection && (
              <span>
                {connection === "verified" ? (
                  <CircleCheck size={15} aria-hidden="true" />
                ) : (
                  <Circle size={15} aria-hidden="true" />
                )}
                {connection === "verified"
                  ? "SDK connection verified"
                  : "Awaiting SDK connection check"}
              </span>
            )}
            <span>
              {lastRecording ? (
                <CircleCheck size={15} aria-hidden="true" />
              ) : (
                <Circle size={15} aria-hidden="true" />
              )}
              {lastRecording
                ? `Last run received ${dateLabel(lastRecording)}`
                : "Awaiting first recording"}
            </span>
            {!lastRecording && (
              <Link href="/docs#recording-sdk">
                SDK setup <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}
