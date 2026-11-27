"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../../../_lib/api";

type Finding = {
  category: string;
  severity: string;
  summary: string;
  verification: string;
  evidence: string[];
};
type Analysis = { status: string; findings: Finding[] };
type Suite = { id: string; name: string; fixture_digest: string };

export function Diagnostics({
  path,
  project,
  eligible,
  canEdit,
  revision,
  onSelect,
}: {
  path: string;
  project: string;
  eligible: boolean;
  canEdit: boolean;
  revision: string | null;
  onSelect: (id: string) => void;
}) {
  const [analysis, setAnalysis] = useState<Analysis>();
  const [csrf, setCsrf] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suite, setSuite] = useState<Suite>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void api<Analysis>(`${path}/findings`, { signal })
      .then((data) => {
        if (!signal.aborted) setAnalysis(data);
      })
      .catch((failure: Error) => {
        if (!signal.aborted) setError(failure.message);
      });
    if (canEdit)
      void api<{ csrfToken: string }>("/me", { signal })
        .then((profile) => {
          if (!signal.aborted) setCsrf(profile.csrfToken);
        })
        .catch((failure: Error) => {
          if (!signal.aborted) setError(failure.message);
        });
    return () => controller.abort();
  }, [path, canEdit]);

  async function analyze() {
    setError("");
    setBusy(true);
    try {
      setAnalysis(
        await api<Analysis>(`${path}/diagnostics`, { method: "POST", csrf }),
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Analysis failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const assertions: { kind: string; field: string; value?: boolean }[] = [
      {
        kind: "output_equals",
        field: String(values.get("field")),
        value: values.get("expected") === "true",
      },
    ];
    const forbidden = String(values.get("forbidden") ?? "").trim();
    if (forbidden)
      assertions.push({ kind: "tool_forbidden", field: forbidden });
    setError("");
    setBusy(true);
    try {
      setSuite(
        await api<Suite>(`${path}/regression-suites`, {
          method: "POST",
          csrf,
          body: { name: values.get("name"), approved: true, assertions },
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The suite could not be approved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="projects-section diagnostics-section"
      aria-labelledby="diagnostics-heading"
    >
      <h2 id="diagnostics-heading">Diagnostics and regression</h2>
      <p>Local deterministic rules link findings to the recorded evidence.</p>
      {error && <p role="alert">{error}</p>}
      {canEdit && (
        <button
          className="button button-secondary"
          type="button"
          disabled={busy || !csrf}
          onClick={() => void analyze()}
        >
          {busy ? "Working…" : "Analyze recording"}
        </button>
      )}
      {analysis?.status === "not_analyzed" && (
        <p role="status">Analysis has not run for this recording.</p>
      )}
      {analysis?.status === "stale" && (
        <p role="status">
          New events arrived. Analyze again to refresh the findings.
        </p>
      )}
      {analysis?.status === "complete" && analysis.findings.length === 0 && (
        <p role="status">No verified finding in the available events.</p>
      )}
      {!!analysis?.findings.length && (
        <ul className="analysis-findings">
          {analysis.findings.map((finding) => (
            <li key={`${finding.category}:${finding.evidence[0]}`}>
              <h3>{finding.summary}</h3>
              <p>
                {finding.severity} severity · {finding.verification}
              </p>
              <div>
                {finding.evidence.map((event, index) => (
                  <button
                    type="button"
                    className="text-link"
                    key={event}
                    onClick={() => onSelect(event)}
                  >
                    Evidence {index + 1}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && eligible && (
        <details className="regression-review">
          <summary>Save as regression test</summary>
          <p>
            Fixture source <code>{revision?.slice(0, 12)}</code>. Candidate
            execution must match the captured boundaries without live tools.
          </p>
          <form onSubmit={(event) => void approve(event)}>
            <label>
              Suite name
              <input required name="name" maxLength={80} />
            </label>
            <label>
              Output field
              <input
                required
                name="field"
                maxLength={120}
                defaultValue="eligible"
                pattern="[A-Za-z0-9_.:\\-]+"
              />
            </label>
            <label>
              Expected boolean
              <select name="expected">
                <option value="false">False</option>
                <option value="true">True</option>
              </select>
            </label>
            <label>
              Forbidden tool call site
              <input name="forbidden" maxLength={120} placeholder="Optional" />
            </label>
            <label className="regression-confirmation">
              <input type="checkbox" required /> I reviewed the fixture and the
              assertions.
            </label>
            <button className="button button-primary" disabled={busy || !csrf}>
              Approve regression suite
            </button>
          </form>
        </details>
      )}
      {suite && (
        <p role="status">
          Approved {suite.name}.{" "}
          <a
            className="button button-secondary"
            href={`/api/v1/projects/${project}/regression-suites/${suite.id}/download`}
            download
          >
            Download approved suite
          </a>
        </p>
      )}
    </section>
  );
}
