type TraceStep = {
  name: string;
  kind: "Run" | "Tool" | "Decision";
  offset: number;
  duration: number;
  input: Record<string, string | number | boolean>;
  output: Record<string, string | number | boolean>;
  failed?: boolean;
};

export const sampleRun = {
  id: "run_8f3a21",
  project: "Refund eligibility",
  agent: "refund-agent",
  duration: 640,
  steps: [
    {
      name: "Receive request",
      kind: "Run",
      offset: 0,
      duration: 24,
      input: { order_id: "demo_1042" },
      output: { request_type: "refund_eligibility" },
    },
    {
      name: "Load order",
      kind: "Tool",
      offset: 24,
      duration: 155,
      input: { order_id: "demo_1042" },
      output: { order_age_days: 45 },
    },
    {
      name: "Read refund policy",
      kind: "Tool",
      offset: 179,
      duration: 237,
      input: { region: "demo" },
      output: { window_days: 30 },
    },
    {
      name: "Evaluate eligibility",
      kind: "Decision",
      offset: 416,
      duration: 167,
      input: { order_age_days: 45, policy_window_days: 30 },
      output: { eligible: true, expected_eligible: false },
      failed: true,
    },
    {
      name: "Return decision",
      kind: "Run",
      offset: 583,
      duration: 57,
      input: { order_id: "demo_1042", eligible: true },
      output: { decision: "eligible" },
    },
  ] satisfies TraceStep[],
};

export const failureStep = sampleRun.steps.findIndex((step) => step.failed);
