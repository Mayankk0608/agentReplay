"use client";

import { ArrowUpRight, ChevronDown, Search, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { sampleRun } from "../../../_lib/sample";

export function TraceList() {
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const hasMatch =
    status !== "succeeded" &&
    [sampleRun.id, sampleRun.project, sampleRun.agent].some((value) =>
      value.toLowerCase().includes(query.trim().toLowerCase()),
    );

  return (
    <section className="trace-list" aria-label="Example runs">
      <div className="trace-list-filters">
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Filter example runs"
            placeholder="Filter runs"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="trace-status-filter">
          Status
          <span className="select-control">
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">Any status</option>
              <option value="failed">Failed</option>
              <option value="succeeded">Succeeded</option>
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </span>
        </label>
      </div>
      {hasMatch ? (
        <div
          className="trace-table-wrap"
          role="region"
          aria-label="Execution results"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Run</th>
                <th scope="col" className="trace-agent-column">
                  Agent
                </th>
                <th scope="col">Status</th>
                <th scope="col">Duration</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <Link href="/app/replay">
                    <code>{sampleRun.id}</code>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  <span className="trace-agent-inline">{sampleRun.agent}</span>
                </td>
                <td className="trace-agent-column">{sampleRun.agent}</td>
                <td>
                  <span className="run-status">
                    <X size={15} aria-hidden="true" /> Failed
                  </span>
                </td>
                <td>
                  <code>{sampleRun.duration} ms</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="workspace-empty">
          <div role="status">
            <h2>No matching runs</h2>
            <p>Try a different run name or status.</p>
          </div>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setQuery("");
              setStatus("all");
              search.current?.focus();
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}
