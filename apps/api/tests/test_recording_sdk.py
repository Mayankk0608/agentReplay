import json
from uuid import uuid4

import pytest
from agentreplay_sdk import Capture, Recorder


class BufferedRecorder(Recorder):
    def __init__(self, *, accepted: bool = True) -> None:
        super().__init__("http://127.0.0.1", uuid4(), "fictional-key")
        self.accepted = accepted
        self.events: list[dict[str, object]] = []

    def _post(self, operation: str, content: bytes | None, retries: int = 2) -> bool:
        assert content is not None
        self.events.extend(json.loads(content)["events"])
        return self.accepted


def test_capture_policy_preserves_hierarchy_without_secret_values() -> None:
    recorder = BufferedRecorder()
    with recorder.run(
        "agent", version="v1", input_data={"private": "hidden-default"}
    ) as run:

        def child() -> dict[str, int]:
            return run.tool(
                "load",
                {"region": "test", "password": "hidden-secret"},
                lambda: {"count": 10},
                Capture(frozenset({"region", "password"}), frozenset({"count"})),
            )

        assert run.function("parent", child) == {"count": 10}

    events = sorted(recorder.events, key=lambda event: int(str(event["sequence"])))
    assert events[0]["data"] == {
        "agent": "agent",
        "version": "v1",
        "environment": "development",
        "source_revision": None,
        "input": None,
        "payload_state": "omitted",
    }
    assert events[2]["parent_event_id"] == events[1]["event_id"]
    assert "hidden" not in json.dumps(events)
    detail = events[2]["data"]
    assert isinstance(detail, dict)
    assert detail["arguments"] == {"region": "test"}
    assert detail["payload_state"] == "redacted"


def test_unavailable_delivery_preserves_agent_exception_and_counts() -> None:
    recorder = BufferedRecorder(accepted=False)

    def fail() -> None:
        raise ValueError("hidden-error-content")

    with pytest.raises(ValueError, match="hidden-error-content"):
        with recorder.run("agent", version="v1") as run:
            run.function("failing operation", fail)
    assert recorder.sent_events == 0
    assert recorder.unsent_events == 3
    assert "hidden-error-content" not in json.dumps(recorder.events)
