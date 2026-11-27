import hashlib
import json
from pathlib import Path
from uuid import uuid4

import pytest
from agentreplay_cli.__main__ import run
from agentreplay_cli.bundle import canonical, fixture

SAMPLE = """
import os
import socket

def agentreplay_entry(scope, inputs, version):
    def forbidden():
        raise AssertionError("Live callback was executed")

    try:
        socket.socket()
    except PermissionError:
        pass
    else:
        raise AssertionError("Socket creation was allowed")

    try:
        with open(os.devnull): pass
    except PermissionError:
        pass
    else:
        raise AssertionError("Filesystem open was allowed")

    assert "AGENTREPLAY_TEST_SECRET" not in os.environ
    order = scope.tool("order", {"id": inputs["id"]}, forbidden)
    return {"eligible": order["age"] < 30}
"""


def recording(source: bytes) -> dict[str, object]:
    return {
        "bundle_version": 1,
        "schema_version": 1,
        "adapter_version": 1,
        "run_id": str(uuid4()),
        "source_revision": hashlib.sha256(source).hexdigest(),
        "agent_version": "v1",
        "input": {"id": "fictional"},
        "recorded_output": {"eligible": False},
        "recorded_outcome": "ok",
        "boundaries": [
            {
                "index": 1,
                "event_id": str(uuid4()),
                "kind": "tool.call",
                "site": "order",
                "arguments": {"id": "fictional"},
                "result": {"age": 45},
            }
        ],
    }


def test_replay_blocks_live_tools_network_files_and_credentials(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AGENTREPLAY_TEST_SECRET", "fictional")
    source = tmp_path / "agent.py"
    source.write_text(SAMPLE)
    data = recording(source.read_bytes())
    assert run(source, data, "v1") == {
        "status": "reproduced",
        "calls": ["order"],
        "outcome": "ok",
        "output": {"eligible": False},
    }


@pytest.mark.parametrize("change", ["argument", "missing", "extra", "revision"])
def test_replay_fails_closed(tmp_path: Path, change: str) -> None:
    source = tmp_path / "agent.py"
    source.write_text(SAMPLE)
    data = recording(source.read_bytes())
    if change == "argument":
        data["input"] = {"id": "different"}
    elif change == "missing":
        data["boundaries"] = []
    elif change == "extra":
        assert isinstance(data["boundaries"], list)
        data["boundaries"].append(data["boundaries"][0])
    else:
        source.write_text(SAMPLE + "\n")
    assert run(source, data, "v1")["status"] == "mismatch"


def test_fixture_digest_and_shape_validation(tmp_path: Path) -> None:
    data = recording(SAMPLE.encode())
    path = tmp_path / "fixture.json"
    digest = hashlib.sha256(canonical(data)).hexdigest()
    path.write_text(json.dumps({"fixture": data, "sha256": digest}))
    assert fixture(path) == data
    data["recorded_output"] = None
    path.write_text(json.dumps({"fixture": data, "sha256": digest}))
    with pytest.raises(ValueError, match="modified replay fixture"):
        fixture(path)


def test_replay_timeout(tmp_path: Path) -> None:
    path = tmp_path / "agent.py"
    path.write_text(
        "def agentreplay_entry(scope, inputs, version):\n    while True: pass\n"
    )
    assert (
        run(path, recording(path.read_bytes()), "v1", timeout=0.2)["status"]
        == "timeout"
    )
