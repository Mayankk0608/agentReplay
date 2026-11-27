import hashlib
import hmac
import json
import re
from pathlib import Path
from typing import Any
from uuid import UUID

MAX_BUNDLE_BYTES = 2 * 1024 * 1024 + 4096


def canonical(value: Any) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()


def read_json(path: Path) -> Any:
    with path.open("rb") as source:
        payload = source.read(MAX_BUNDLE_BYTES + 1)
    if len(payload) > MAX_BUNDLE_BYTES:
        raise ValueError("Fixture exceeds the size limit.")
    return json.loads(payload)


def fixture(path: Path) -> dict[str, Any]:
    try:
        return validate(read_json(path))
    except (OSError, RecursionError) as error:
        raise ValueError("Invalid, incomplete, or modified replay fixture.") from error


def validate(record: Any) -> dict[str, Any]:
    try:
        data = record["fixture"]
        if not isinstance(data, dict):
            raise ValueError("Invalid fixture shape")
        expected = record["sha256"]
        if not isinstance(expected, str) or not hmac.compare_digest(
            expected, hashlib.sha256(canonical(data)).hexdigest()
        ):
            raise ValueError("Fixture digest does not match")
        if [
            data[key] for key in ("bundle_version", "schema_version", "adapter_version")
        ] != [1, 1, 1]:
            raise ValueError("Unsupported fixture version")
        UUID(data["run_id"])
        if not re.fullmatch(r"[a-f0-9]{64}", data["source_revision"]) or not isinstance(
            data["input"], dict
        ):
            raise ValueError("Missing source digest or run input")
        if not isinstance(data["agent_version"], str) or data[
            "recorded_outcome"
        ] not in {"ok", "error"}:
            raise ValueError("Unsupported recorded outcome")
        calls = data["boundaries"]
        if not isinstance(calls, list) or not 1 <= len(calls) <= 64:
            raise ValueError("Unsupported number of boundary calls")
        for index, call in enumerate(calls, 1):
            UUID(call["event_id"])
            if (
                call["kind"] not in {"tool.call", "model.call"}
                or call["index"] != index
                or not isinstance(call["arguments"], dict)
                or not isinstance(call["site"], str)
            ):
                raise ValueError("Invalid boundary call")
            if call["kind"] == "model.call" and (
                not isinstance(call["result"], dict)
                or not isinstance(call["result"].get("output_text"), str)
            ):
                raise ValueError("Invalid model response")
            call["result"]
        data["recorded_output"]
        return data
    except (ValueError, TypeError, KeyError, RecursionError) as error:
        raise ValueError("Invalid, incomplete, or modified replay fixture.") from error
