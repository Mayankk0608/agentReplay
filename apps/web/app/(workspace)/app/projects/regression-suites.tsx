"use client";

import { useEffect, useState } from "react";
import { api } from "../../../_lib/api";

type Suite = { id: string; name: string; fixture_digest: string };

export function RegressionSuites({ project }: { project: string }) {
  const [suites, setSuites] = useState<Suite[]>();
  const [error, setError] = useState("");
  const path = `/projects/${project}/regression-suites`;

  useEffect(() => {
    const controller = new AbortController();
    void api<Suite[]>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setSuites(data);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [path]);

  return (
    <section className="projects-subsection" aria-labelledby="suites-heading">
      <h2 id="suites-heading">Regression suites</h2>
      {error && <p role="alert">{error}</p>}
      {!suites && !error && <p role="status">Loading suites…</p>}
      {suites?.length === 0 && (
        <p>No approved suites. Review assertions from an eligible recording.</p>
      )}
      {!!suites?.length && (
        <ul className="project-list keys-list">
          {suites.map((suite) => (
            <li key={suite.id}>
              <span>
                {suite.name}
                <small>
                  Approved fixture{" "}
                  <code>{suite.fixture_digest.slice(0, 12)}</code>
                </small>
              </span>
              <a href={`/api/v1${path}/${suite.id}/download`} download>
                Download suite
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
