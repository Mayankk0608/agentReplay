export const publicNavigation = [
  { label: "Product", href: "/product" },
  { label: "Developers", href: "/developers" },
  { label: "Integrations", href: "/integrations" },
  { label: "Pricing", href: "/pricing" },
  { label: "Documentation", href: "/docs" },
];

type Topic = {
  title: string;
  description: string;
  action: { label: string; href: string };
  sections: { id: string; title: string; body: string }[];
};

export const topics: Record<string, Topic> = {
  product: {
    title: "Agent reliability, step by step.",
    description:
      "Follow a failed decision from its recorded inputs to the regression case that can catch it again.",
    action: { label: "Inspect the sample", href: "/app/replay" },
    sections: [
      {
        id: "recording",
        title: "Recording",
        body: "The Python SDK captures observable function, model and tool boundaries. Ordered steps and capture policies make it clear which inputs and responses are available for investigation.",
      },
      {
        id: "replay",
        title: "Replay",
        body: "Recorded playback walks through stored events. The sample lets you scrub the sequence and inspect the original input and output of each step. Strict replay runs supported, trusted Python locally without external access.",
      },
      {
        id: "diagnostics",
        title: "AI diagnostics",
        body: "Start with the evidence. In the sample, a 45-day-old order was accepted under a 30-day policy. Deterministic diagnostics link verified findings to those recorded events.",
      },
      {
        id: "regression",
        title: "Regression testing",
        body: "A reviewed assertion will capture expected behavior for CI. For the refund example, that assertion requires an ineligible decision and forbids issuing a refund.",
      },
    ],
  },
  developers: {
    title: "Start with a trace.",
    description:
      "Explore the event contract and the local workflow for reproducing a failed agent decision.",
    action: { label: "Run the preview locally", href: "/docs#run-locally" },
    sections: [
      {
        id: "capture",
        title: "Capture observable boundaries",
        body: "The versioned event design records sequence, parent, duration, status and permitted payload fields. The current workspace contains a fictional recording you can inspect without an account or provider key.",
      },
      {
        id: "tooling",
        title: "Python and CI tooling",
        body: "The local SDK supports explicit Python instrumentation and one model adapter. The CLI can run approved regression fixtures in GitHub Actions and write a machine-readable result.",
      },
    ],
  },
  integrations: {
    title: "Integrate at the boundaries.",
    description:
      "AgentReplay is designed around explicit Python, model, tool and CI boundaries.",
    action: {
      label: "Read the developer workflow",
      href: "/developers#tooling",
    },
    sections: [
      {
        id: "python",
        title: "Python",
        body: "The SDK supports explicit instrumentation and a synchronous Responses adapter. LangGraph support depends on validating its versions and event mapping.",
      },
      {
        id: "ci",
        title: "GitHub Actions",
        body: "The regression workflow runs an approved fictional fixture and uses the CLI exit status to fail on a broken assertion. Hosted merge gating requires repository configuration.",
      },
    ],
  },
  pricing: {
    title: "Pricing is upcoming.",
    description:
      "The local demo is available without an account. Plan details will be published when they are available.",
    action: { label: "Open the sample workspace", href: "/app" },
    sections: [
      {
        id: "preview",
        title: "Explore the preview",
        body: "Open the example workspace to inspect the refund trace, see coverage and compare the recorded decision against the expected outcome.",
      },
    ],
  },
  security: {
    title: "Understand the execution boundary.",
    description:
      "Inspect how the preview handles sample data and how the planned replay modes differ.",
    action: {
      label: "Read about execution modes",
      href: "/docs#execution-modes",
    },
    sections: [
      {
        id: "sample-data",
        title: "Sample data",
        body: "The preview uses fictional order identifiers and embedded fixture data. It can display decision inputs and outputs without contacting a model, payment system or tool.",
      },
      {
        id: "replay-boundary",
        title: "Replay boundary",
        body: "Recorded playback reads historical events. The local strict runner validates supported boundary calls from trusted code and stops on missing or mismatched input.",
      },
    ],
  },
  changelog: {
    title: "Changelog",
    description: "Development milestones for the AgentReplay preview.",
    action: { label: "View the current preview", href: "/app" },
    sections: [
      {
        id: "preview",
        title: "Public site and sample workspace",
        body: "Added interactive refund trace playback, responsive navigation, documentation, account screen previews and shared theme preferences.",
      },
      {
        id: "foundation",
        title: "Local foundation",
        body: "Introduced the Next.js web service, FastAPI health checks, PostgreSQL, Alembic and reproducible local environment.",
      },
    ],
  },
};

export function getTopic(slug: string) {
  return Object.hasOwn(topics, slug) ? topics[slug] : undefined;
}
