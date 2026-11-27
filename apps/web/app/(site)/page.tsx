import { ArrowDown, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { TraceDemo } from "../_components/trace-demo";
import { topics } from "../_lib/catalog";
import { publicMetadata } from "../_lib/metadata";
import { failureStep, sampleRun } from "../_lib/sample";

export const metadata = publicMetadata(
  "Debug the unpredictable",
  "Explore an agent execution in the AgentReplay preview and follow a recorded failure from tool output to decision.",
  "/",
);

const features = [
  {
    title: "Recording",
    id: "recording",
    text: "Capture the tool calls and context behind an agent decision.",
  },
  {
    title: "Replay",
    id: "replay",
    text: "Walk the recorded execution step by step and inspect what each boundary returned.",
  },
  {
    title: "AI diagnostics",
    id: "diagnostics",
    text: "Connect an unexpected outcome to the evidence that explains it.",
  },
  {
    title: "Regression testing",
    id: "regression",
    text: "Turn a failed outcome into a reviewed assertion for CI.",
  },
];

export default function Home() {
  const event = sampleRun.steps[failureStep];

  return (
    <main id="main-content" tabIndex={-1}>
      <div className="site-width">
        <section className="site-hero">
          <div className="hero-title">
            <p>Agent execution debugging</p>
            <h1>Debug the unpredictable.</h1>
          </div>
          <div className="hero-aside">
            <p>
              Record every agent execution. Replay the moments that fail. Ship
              AI you can trust.
            </p>
            <div className="hero-actions">
              <Link
                href="/start"
                prefetch={false}
                className="button button-primary"
              >
                Get started <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <a href="#demo" className="button button-secondary">
                View demo <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <section
          id="demo"
          className="site-demo"
          aria-label="Interactive product demo"
          tabIndex={-1}
        >
          <TraceDemo />
          <p className="demo-caption">
            <span>Example workspace / {sampleRun.project}</span>
            <Link href="/app/replay">
              Explore demo in Replay Studio{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </p>
        </section>

        <section className="editorial-section landing-story">
          <div>
            <h2>Find the decision that broke the run.</h2>
            <p>
              When a run goes wrong, the final answer tells only part of the
              story. The steps before it show what the agent saw and how it
              decided.
            </p>
          </div>
          <ol className="workflow-list">
            {features.map(({ title, id, text }) => (
              <li key={id}>
                <Link href={`/product#${id}`}>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                  <ArrowUpRight size={19} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className="editorial-section developer-section">
          <div>
            <h2>Start with the evidence.</h2>
            <p>
              The refund example records the order age, policy window and the
              agent’s decision. Turn that evidence into an assertion you can run
              against the next version of your agent.
            </p>
            <div className="inline-links">
              <Link href="/docs#recording-sdk">
                Record your first run{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/integrations">
                Integration support{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <figure className="fixture-code" data-scheme="dark">
            <figcaption>
              Example · <code>evaluate_eligibility.json</code>
            </figcaption>
            <pre>
              <code>
                {JSON.stringify(
                  { input: event.input, output: event.output },
                  null,
                  2,
                )}
              </code>
            </pre>
          </figure>
        </section>

        <section className="editorial-section short-section">
          <div>
            <h2>Security and privacy</h2>
            <p>{topics.security.description}</p>
            <Link href="/security" className="text-link">
              Read the execution boundary{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div>
            <h2>Pricing is upcoming.</h2>
            <p>{topics.pricing.description}</p>
            <Link href="/pricing" className="text-link">
              Pricing details <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="editorial-section faq-section">
          <h2>Frequently asked questions</h2>
          <div>
            <details>
              <summary>Does this demo execute an agent?</summary>
              <p>
                Recorded playback reads the embedded synthetic trace. It makes
                no tool, provider or payment calls.
              </p>
            </details>
            <details>
              <summary>What went wrong in the example?</summary>
              <p>
                The agent accepted a 45-day-old order under a policy that allows
                30 days. Select the decision and policy steps to see their
                captured inputs and outputs.
              </p>
            </details>
            <details>
              <summary>Where can I read about strict replay?</summary>
              <p>
                <Link href="/docs#execution-modes">
                  Read about execution modes
                </Link>{" "}
                and the trusted local runner.
              </p>
            </details>
          </div>
        </section>

        <section className="editorial-section closing-section">
          <h2>Follow the failed run.</h2>
          <Link href="/app" className="button button-primary">
            Open the workspace <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </main>
  );
}
