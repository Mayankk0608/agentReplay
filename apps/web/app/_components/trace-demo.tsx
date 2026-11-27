"use client";

import {
  ArrowDownRight,
  ArrowRight,
  Braces,
  Check,
  ChevronRight,
  CircleDot,
  GitBranch,
  ListTree,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SquareTerminal,
  X,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { failureStep, sampleRun } from "../_lib/sample";
import "./trace-demo.css";

const panels = ["Steps", "Graph", "Inspector"] as const;
const inspectorViews = ["Details", "Input", "Output"] as const;
const { steps, duration } = sampleRun;
const last = steps.length - 1;

export function TraceDemo() {
  const [elapsed, setElapsed] = useState(steps[failureStep].offset);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<(typeof panels)[number]>("Steps");
  const [view, setView] = useState<(typeof inspectorViews)[number]>("Details");
  const inspectorHeading = useRef<HTMLHeadingElement>(null);
  const selected = steps.findLastIndex((event) => event.offset <= elapsed);
  const step = steps[selected];

  useEffect(() => {
    if (!playing) return;

    const tick = window.setTimeout(() => {
      if (selected === last) {
        setElapsed(duration);
        setPlaying(false);
      } else {
        setElapsed(steps[selected + 1].offset);
      }
    }, 700);
    return () => window.clearTimeout(tick);
  }, [selected, playing]);

  function scrub(time: number) {
    setPlaying(false);
    setElapsed(time);
  }

  function seek(index: number) {
    scrub(steps[index].offset);
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }

    if (selected === last) setElapsed(0);
    setPlaying(true);
  }

  return (
    <div
      className="trace-demo"
      data-scheme="dark"
      data-panel={panel.toLowerCase()}
    >
      <header className="trace-top">
        <div className="trace-location">
          <SquareTerminal size={17} aria-hidden="true" />
          <span>Replay Studio</span>
          <ChevronRight size={13} aria-hidden="true" />
          <code>{sampleRun.id}</code>
        </div>
        <div className="trace-labels">
          <span className="trace-mode">
            <CircleDot size={13} aria-hidden="true" /> Recorded playback
          </span>
          <span className="trace-fixture">Synthetic trace</span>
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
            <ListTree size={15} aria-hidden="true" />
            Execution steps
            <span className="trace-count">{steps.length}</span>
          </div>
          <ol>
            {steps.map((event, index) => (
              <li key={event.name}>
                <button
                  type="button"
                  aria-current={selected === index ? "step" : undefined}
                  onClick={() => seek(index)}
                >
                  <span className="step-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="step-title">{event.name}</span>
                  <span className="step-duration">{event.duration} ms</span>
                  {event.failed && <span className="sr-only">Failed</span>}
                  {event.failed ? (
                    <X size={14} aria-hidden="true" />
                  ) : (
                    <Check size={13} aria-hidden="true" />
                  )}
                </button>
              </li>
            ))}
          </ol>
          <div className="trace-summary">
            <span>
              <X size={14} aria-hidden="true" /> Failed run
            </span>
            <code>{sampleRun.duration} ms</code>
          </div>
        </section>

        <section
          className="trace-panel trace-graph"
          aria-label="Execution graph"
        >
          <div className="trace-panel-heading">
            <GitBranch size={15} aria-hidden="true" /> Execution graph
          </div>
          <ol>
            {steps.map((event, index) => (
              <li key={event.name} data-traversed={index <= selected}>
                <button
                  type="button"
                  aria-current={selected === index ? "step" : undefined}
                  onClick={() => seek(index)}
                  aria-label={`${event.name}${event.failed ? ", failed" : ""}`}
                >
                  {event.failed ? (
                    <X size={15} aria-hidden="true" />
                  ) : (
                    <span className="graph-node-dot" aria-hidden="true" />
                  )}
                  <span>{event.name}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="trace-panel trace-inspector"
          aria-label="Step inspector"
        >
          <div className="trace-panel-heading">
            <Braces size={15} aria-hidden="true" /> Step inspector
          </div>
          <div className="inspector-content">
            <div className="inspector-step">
              <h3 ref={inspectorHeading} tabIndex={-1}>
                {step.name}
              </h3>
              <p>
                <span>{step.kind}</span>
                <span>{step.duration} ms</span>
                <span>{step.failed ? "Failed" : "Succeeded"}</span>
              </p>
            </div>
            <div
              className="inspector-tabs"
              role="group"
              aria-label="Inspector views"
            >
              {inspectorViews.map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={item === view}
                  onClick={() => setView(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {view === "Details" ? (
              step.failed ? (
                <div className="trace-evidence">
                  <p>
                    <X size={15} aria-hidden="true" /> Eligibility mismatch
                  </p>
                  <p>
                    The order is 45 days old. The policy allows 30 days, yet the
                    agent returned eligible.
                  </p>
                  <button type="button" onClick={() => seek(failureStep - 1)}>
                    View policy step{" "}
                    <ArrowDownRight size={14} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <dl className="trace-step-timing">
                  <div>
                    <dt>Started</dt>
                    <dd>{step.offset} ms</dd>
                  </div>
                  <div>
                    <dt>Finished</dt>
                    <dd>{step.offset + step.duration} ms</dd>
                  </div>
                </dl>
              )
            ) : (
              <pre className="trace-payload">
                <code>
                  {JSON.stringify(
                    view === "Input" ? step.input : step.output,
                    null,
                    2,
                  )}
                </code>
              </pre>
            )}
          </div>
        </section>
      </div>

      <div
        className="trace-transport"
        aria-label="Playback controls"
        role="group"
      >
        <div className="trace-buttons">
          <button
            type="button"
            className="icon-button"
            aria-label="Previous step"
            disabled={selected === 0}
            onClick={() => seek(selected - 1)}
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="icon-button trace-play"
            aria-label={playing ? "Pause playback" : "Play recording"}
            onClick={togglePlayback}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Next step"
            disabled={selected === last}
            onClick={() => seek(selected + 1)}
          >
            <SkipForward size={16} />
          </button>
        </div>
        <div className="trace-scrubber">
          <div
            className="trace-rail"
            style={
              {
                "--playhead": `${(elapsed / duration) * 100}%`,
              } as CSSProperties
            }
          >
            <div className="trace-axis" aria-hidden="true">
              {steps.map((event) => (
                <span
                  key={event.name}
                  style={{
                    insetInlineStart: `${(event.offset / duration) * 100}%`,
                  }}
                />
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={duration}
              value={elapsed}
              aria-label="Execution timeline"
              aria-valuetext={`${elapsed} of ${duration} milliseconds, step ${selected + 1}, ${step.name}`}
              onChange={(event) => scrub(event.target.valueAsNumber)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "ArrowUp") {
                  event.preventDefault();
                  if (selected === last) scrub(duration);
                  else seek(selected + 1);
                }
                if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
                  event.preventDefault();
                  seek(Math.max(0, selected - 1));
                }
              }}
            />
          </div>
          <div className="trace-timestamps">
            <span>{elapsed} ms</span>
            <span>{duration} ms</span>
          </div>
        </div>
        <button
          type="button"
          className="trace-jump"
          onClick={() => {
            seek(failureStep);
            setView("Details");
            setPanel("Inspector");
            window.requestAnimationFrame(() =>
              inspectorHeading.current?.focus(),
            );
          }}
        >
          Jump to failure <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
