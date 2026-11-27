"""Fictional recording and replay example. Providers have no network or payment actions."""

import argparse
import hashlib
import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from agentreplay_sdk import Capture, Recorder

RUN_CAPTURE = Capture(frozenset({"order_id"}), frozenset({"eligible"}))
TOOL_ORDER = Capture(frozenset({"order_id"}), frozenset({"order_age_days"}))
TOOL_POLICY = Capture(frozenset({"region"}), frozenset({"window_days"}))
MODEL_CAPTURE = Capture(frozenset({"model", "input"}), frozenset({"output_text"}))


@dataclass(frozen=True)
class FictionalUsage:
    input_tokens: int = 12
    output_tokens: int = 6


@dataclass(frozen=True)
class FictionalResponse:
    output_text: str
    usage: FictionalUsage = FictionalUsage()


class FictionalModel:
    def create(self, *, model: str, input: str, stream: bool) -> FictionalResponse:
        return FictionalResponse("Read the order age and the refund policy.")


def load_order(order_id: str) -> dict[str, int]:
    return {"order_age_days": 45}


def read_policy() -> dict[str, int]:
    return {"window_days": 30}


def decide(scope: Any, order_id: str, *, buggy: bool) -> dict[str, bool]:
    scope.model_response(
        "refund.choose-evidence",
        FictionalModel(),
        model="fictional-refund-model",
        input="Choose evidence for a refund eligibility check.",
        capture=MODEL_CAPTURE,
    )
    order = scope.tool(
        "refund.order", {"order_id": order_id}, lambda: load_order(order_id), TOOL_ORDER
    )
    policy = scope.tool("refund.policy", {"region": "demo"}, read_policy, TOOL_POLICY)
    expected = order["order_age_days"] <= policy["window_days"]
    eligible = not expected if buggy else expected
    scope.checkpoint(
        "Eligibility decision",
        {"eligible": eligible, "expected_eligible": expected},
        Capture(result=frozenset({"eligible", "expected_eligible"})),
    )
    if eligible != expected:
        scope.failure("Eligibility mismatch")
    return {"eligible": eligible}


def agentreplay_entry(
    scope: Any, inputs: dict[str, Any], version: str
) -> dict[str, bool]:
    if version not in {"buggy", "fixed"}:
        raise ValueError("Unsupported fictional agent version")
    return decide(scope, inputs["order_id"], buggy=version == "buggy")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", choices=["buggy", "fixed"], required=True)
    args = parser.parse_args()
    recorder = Recorder(
        os.environ["AGENTREPLAY_API_URL"],
        os.environ["AGENTREPLAY_PROJECT_ID"],
        os.environ["AGENTREPLAY_INGESTION_KEY"],
    )
    if not recorder.check():
        print("Ingestion key authentication failed.")
        return 1
    order_id = "demo_1042"
    with recorder.run(
        "refund-agent",
        version=args.revision,
        source_revision=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        input_data={"order_id": order_id},
        capture=RUN_CAPTURE,
    ) as recording:
        recording.output(
            agentreplay_entry(recording, {"order_id": order_id}, args.revision)
        )
    print(
        json.dumps(
            {
                "run_id": str(recording.id),
                "sent": recorder.sent_events,
                "unsent": recorder.unsent_events,
            }
        )
    )
    return 1 if recorder.unsent_events else 0


if __name__ == "__main__":
    raise SystemExit(main())
