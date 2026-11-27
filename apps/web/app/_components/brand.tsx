import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="AgentReplay home">
      <span className="brand-mark" aria-hidden="true" />
      <span className="brand-name">
        agentreplay<span>.</span>
      </span>
    </Link>
  );
}
