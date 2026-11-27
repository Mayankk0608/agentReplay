"use client";

import {
  Check,
  CircleDot,
  GitBranch,
  ListTree,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import type { EventInfo } from "./recorded-run";
import "../../../../_components/trace-demo.css";

const panels = ["Steps", "Graph", "Inspector"] as const;

export function Studio({
  runId,
  events,
  selected,
  onSelect,
  inspector,
  duration,
  more,
}: {
  runId: string;
  events: EventInfo[];
  selected: string;
  onSelect: (id: string) => void;
  inspector: ReactNode;
  duration: number | null;
  more: ReactNode;
}) {
  const [panel, setPanel] = useState<(typeof panels)[number]>("Steps");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [elapsed, setElapsed] = useState<number>();

  const first = Date.parse(events[0]?.occurred_at ?? "");
  const offsets = events.map((event) =>
    Math.max(0, Date.parse(event.occurred_at) - first),
  );
  const selection = Math.max(
    0,
    events.findIndex((event) => event.event_id === selected),
  );
  const end = Math.max(duration ?? 0, offsets.at(-1) ?? 0, 1);
  const failure = events.find((event) => event.status === "error");
  const checkpoint = events.find((event) => event.type === "checkpoint");
  const next = events[selection + 1];
  const wait =
    Math.max(
      130,
      Math.min(
        1500,
        (offsets[selection + 1] ?? end) - (offsets[selection] ?? 0),
      ),
    ) / speed;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (next) onSelect(next.event_id);
      else {
        setElapsed(end);
        setPlaying(false);
      }
    }, wait);
    return () => window.clearTimeout(timer);
  }, [end, next, onSelect, playing, wait]);

  function seek(event: EventInfo) {
    setPlaying(false);
    setElapsed(undefined);
    onSelect(event.event_id);
  }

  function scrub(value: number) {
    setPlaying(false);
    setElapsed(value);
    const index = Math.max(
      0,
      offsets.findLastIndex((offset) => offset <= value),
    );
    if (events[index]) onSelect(events[index].event_id);
  }

  if (!events.length) return <p>No steps have been recorded.</p>;

  const lookup = new Map(events.map((event) => [event.event_id, event]));
  function depth(event: EventInfo) {
    let parent = event.parent_event_id;
    let level = 0;
    while (parent && lookup.has(parent) && level < 5) {
      level += 1;
      parent = lookup.get(parent)?.parent_event_id ?? null;
    }
    return level;
  }

  return (
    <div className="trace-demo stored-studio" data-panel={panel.toLowerCase()}>
      <header className="trace-top">
        <div className="trace-location">
          <strong>Replay Studio</strong>
          <code>{runId.slice(0, 8)}</code>
        </div>
        <div className="trace-labels">
          <span className="trace-mode">
            <CircleDot size={13} aria-hidden="true" /> Recorded playback
          </span>
          <span className="trace-fixture">Stored recording</span>
        </div>
      </header>

      <div
        className="trace-mobile-tabs"
        role="group"
        aria-label="Replay panels"
      >
        {panels.map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={panel === item}
            onClick={() => setPanel(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="trace-grid">
        <section
          className="trace-panel trace-tree"
          aria-label="Execution steps"
        >
          <div className="trace-panel-heading">
            <ListTree size={15} aria-hidden="true" /> Execution steps{" "}
            <span className="trace-count">{events.length}</span>
          </div>
          <ol>
            {events.map((event) => (
              <li key={event.event_id}>
                <button
                  type="button"
                  aria-current={
                    selected === event.event_id ? "step" : undefined
                  }
                  onClick={() => seek(event)}
                  style={{ "--event-depth": depth(event) } as CSSProperties}
                >
                  <code className="step-index">
                    {String(event.sequence).padStart(2, "0")}
                  </code>
                  <span className="step-title">
                    {event.name}
                    {event.parent_event_id &&
                      !lookup.has(event.parent_event_id) && (
                        <small>Parent unavailable</small>
                      )}
                  </span>
                  <span className="step-duration">{event.duration_ms} ms</span>
                  {event.status === "error" ? (
                    <>
                      <X size={14} aria-hidden="true" />
                      <span className="sr-only">Failed</span>
                    </>
                  ) : event.status === "ok" ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <span className="sr-only">Warning</span>
                  )}
                </button>
              </li>
            ))}
          </ol>
          {more}
        </section>

        <section
          className="trace-panel trace-graph"
          aria-label="Execution graph"
        >
          <div className="trace-panel-heading">
            <GitBranch size={15} aria-hidden="true" /> Execution graph
          </div>
          <ol>
            {events.map((event, index) => {
              const parent = event.parent_event_id
                ? lookup.get(event.parent_event_id)
                : null;
              return (
                <li key={event.event_id} data-traversed={index <= selection}>
                  <button
                    type="button"
                    aria-current={
                      selected === event.event_id ? "step" : undefined
                    }
                    data-gap={!!event.parent_event_id && !parent}
                    onClick={() => seek(event)}
                  >
                    <span className="graph-node-dot" aria-hidden="true" />
                    <span>
                      {event.name}
                      <small>
                        {parent
                          ? `From ${parent.name}`
                          : event.parent_event_id
                            ? "Parent unavailable"
                            : "Root event"}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <section
          className="trace-panel trace-inspector"
          aria-label="Step inspector"
        >
          {inspector}
        </section>
      </div>

      <footer
        className="stored-transport"
        aria-label="Recorded playback controls"
      >
        <div className="stored-transport-buttons">
          <button
            type="button"
            className="icon-button"
            aria-label="Previous step"
            disabled={!selection}
            onClick={() => seek(events[selection - 1])}
          >
            <SkipBack size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="button button-primary"
            aria-label={playing ? "Pause recording" : "Play recording"}
            onClick={() => {
              if (playing) {
                setPlaying(false);
                return;
              }
              if (selection === events.length - 1) onSelect(events[0].event_id);
              setElapsed(undefined);
              setPlaying(true);
            }}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Next step"
            disabled={!next}
            onClick={() => next && seek(next)}
          >
            <SkipForward size={16} aria-hidden="true" />
          </button>
          <label>
            <span className="sr-only">Playback speed</span>
            <select
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
            </select>
          </label>
        </div>
        <label className="stored-timeline">
          <span className="sr-only">Execution timeline</span>
          <input
            type="range"
            min={0}
            max={end}
            value={elapsed ?? offsets[selection] ?? 0}
            onChange={(event) => scrub(Number(event.target.value))}
            onKeyDown={(event) => {
              if (event.key === "Home" || event.key === "End") {
                event.preventDefault();
                seek(
                  event.key === "Home" ? events[0] : events[events.length - 1],
                );
              } else if (event.key.startsWith("Arrow")) {
                event.preventDefault();
                const delta = ["ArrowLeft", "ArrowDown"].includes(event.key)
                  ? -1
                  : 1;
                const index = Math.max(
                  0,
                  Math.min(events.length - 1, selection + delta),
                );
                seek(events[index]);
              }
            }}
          />
          <small>
            {elapsed ?? offsets[selection] ?? 0} / {end} ms
          </small>
        </label>
        <div className="stored-jumps">
          {checkpoint && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                seek(checkpoint);
                setPanel("Inspector");
              }}
            >
              Jump to checkpoint
            </button>
          )}
          {failure && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                seek(failure);
                setPanel("Inspector");
              }}
            >
              Jump to failure
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
