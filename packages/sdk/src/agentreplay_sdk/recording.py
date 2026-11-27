import json
import random
import re
import time
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol, TypeVar
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID, uuid4

T = TypeVar("T")
ResponseType = TypeVar("ResponseType", covariant=True)
REDACTED_NAMES = re.compile(
    r"password|passwd|secret|token|authorization|credential|api.?key|cookie|e.?mail|phone|ssn",
    re.IGNORECASE,
)
MAX_EVENTS = 2000
MAX_BYTES = 2 * 1024 * 1024
BATCH_BYTES = 512 * 1024


@dataclass(frozen=True)
class Capture:
    """Exact permitted field paths, including nested dictionaries."""

    arguments: frozenset[str] = frozenset()
    result: frozenset[str] = frozenset()


def capture_value(
    value: Any, paths: frozenset[str], prefix: str = "", depth: int = 0
) -> tuple[Any, str]:
    if not paths:
        return None, "omitted"
    if depth > 7:
        return None, "truncated"
    if type(value) is dict:
        result: dict[str, Any] = {}
        state = "captured"
        for key, item in value.items():
            if not isinstance(key, str) or len(key) > 80:
                state = "truncated"
                continue
            path = f"{prefix}.{key}" if prefix else key
            if REDACTED_NAMES.search(key) or not any(
                name == path or name.startswith(f"{path}.") for name in paths
            ):
                if state == "captured":
                    state = "redacted"
                continue
            projected, partial = capture_value(item, paths, path, depth + 1)
            result[key] = projected
            if partial != "captured":
                state = partial
            if len(result) >= 40:
                return result, "truncated"
        return result, state
    if depth == 0 and "." not in paths:
        return None, "omitted"
    if isinstance(value, str):
        return (
            (value, "captured") if len(value) <= 2048 else (value[:2048], "truncated")
        )
    if value is None or type(value) in (bool, int, float):
        try:
            encoded = json.dumps(value, allow_nan=False)
            if len(encoded) <= 64:
                return value, "captured"
        except (ValueError, OverflowError):
            pass
    return None, "truncated"


class DoNotRedirect(HTTPRedirectHandler):
    def redirect_request(
        self, req: Request, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


class Responses(Protocol[ResponseType]):
    def create(self, *, model: str, input: str, stream: bool) -> ResponseType: ...


def encode(value: Any) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()


class Recorder:
    def __init__(
        self, origin: str, project_id: UUID | str, key: str, *, timeout: float = 2.0
    ) -> None:
        target = urlsplit(origin)
        if (
            not target.hostname
            or target.username is not None
            or target.path not in {"", "/"}
            or target.query
            or target.fragment
            or (
                target.scheme != "https"
                and (
                    target.scheme != "http"
                    or target.hostname not in {"127.0.0.1", "localhost", "::1"}
                )
            )
        ):
            raise ValueError("Use an HTTPS origin or a local development origin")
        if not 0 < timeout <= 10:
            raise ValueError("Use a timeout between zero and ten seconds")
        self.origin = origin.rstrip("/")
        self.project = str(UUID(str(project_id)))
        self._key = key
        self.timeout = timeout
        self._opener = build_opener(DoNotRedirect())
        self.sent_events = 0
        self.unsent_events = 0

    def _post(self, operation: str, content: bytes | None, retries: int = 2) -> bool:
        endpoint = f"{self.origin}/api/v1/projects/{self.project}/{operation}"
        request = Request(
            endpoint,
            data=content,
            method="POST",
            headers={
                "Authorization": f"Bearer {self._key}",
                "Content-Type": "application/json",
            },
        )
        for attempt in range(retries + 1):
            try:
                with self._opener.open(request, timeout=self.timeout) as response:
                    return 200 <= int(response.status) < 300
            except HTTPError as error:
                if error.code not in {408, 429, 500, 502, 503, 504}:
                    return False
            except (URLError, OSError, ValueError):
                pass
            if attempt < retries:
                time.sleep(0.12 * (2**attempt) + random.uniform(0, 0.04))
        return False

    def check(self) -> bool:
        return self._post("ingestion:check", None, retries=0)

    def _deliver(self, run_id: UUID, entries: list[bytes]) -> None:
        batch: list[bytes] = []
        size = 32
        for event in entries:
            if batch and (len(batch) == 100 or size + len(event) + 1 > BATCH_BYTES):
                self._send_batch(run_id, batch)
                batch.clear()
                size = 32
            batch.append(event)
            size += len(event) + 1
        if batch:
            self._send_batch(run_id, batch)

    def _send_batch(self, run_id: UUID, batch: list[bytes]) -> None:
        payload = b'{"schema_version":1,"events":[' + b",".join(batch) + b"]}"
        if self._post(f"runs/{run_id}/events:batch", payload):
            self.sent_events += len(batch)
        else:
            self.unsent_events += len(batch)

    @contextmanager
    def run(
        self,
        agent: str,
        *,
        version: str,
        environment: str = "development",
        source_revision: str | None = None,
        input_data: Mapping[str, Any] | None = None,
        capture: Capture = Capture(),
    ) -> Iterator["Recording"]:
        scope = Recording(self, capture)
        root, started = scope._start("run.started", "Start execution", None)
        scope._root = root["event_id"]
        captured, state = capture_value(input_data or {}, capture.arguments)
        scope._append(
            root,
            {
                "agent": agent[:80],
                "version": version[:80],
                "environment": environment[:40],
                "source_revision": source_revision[:100] if source_revision else None,
                "input": captured,
                "payload_state": state,
            },
        )
        try:
            yield scope
        except BaseException:
            scope._finish(started, "error")
            raise
        else:
            scope._finish(started, "ok")
        finally:
            self._deliver(scope.id, scope._events)


class Recording:
    def __init__(self, recorder: Recorder, capture: Capture) -> None:
        self.id = uuid4()
        self._root: str | None = None
        self._parent: str | None = None
        self._events: list[bytes] = []
        self._bytes = 0
        self._sequence = 0
        self._boundary = 0
        self._capture = capture
        self._output: Any = None
        self._output_state = "omitted"
        self.dropped = False
        self.failed = False

    def _start(
        self, kind: str, name: str, parent: str | None
    ) -> tuple[dict[str, Any], int]:
        record = {
            "event_id": str(uuid4()),
            "parent_event_id": parent,
            "sequence": self._sequence,
            "type": kind,
            "name": name[:120] or kind,
            "occurred_at": datetime.now(UTC).isoformat(),
            "duration_ms": 0,
            "status": "ok",
        }
        self._sequence += 1
        return record, time.monotonic_ns()

    def _append(
        self, event: dict[str, Any], data: dict[str, Any], *, terminal: bool = False
    ) -> None:
        if event["sequence"] >= 9999 and not terminal:
            self.dropped = True
            return
        event["data"] = data
        try:
            payload = encode(event)
        except (ValueError, TypeError, RecursionError):
            self.dropped = True
            return
        if not terminal and (
            len(payload) > 32768
            or len(self._events) >= MAX_EVENTS
            or self._bytes + len(payload) > MAX_BYTES
        ):
            self.dropped = True
            return
        self._events.append(payload)
        self._bytes += len(payload)

    def output(self, output: Any) -> None:
        self._output, self._output_state = capture_value(output, self._capture.result)

    def _finish(self, started: int, status: str) -> None:
        if self.failed:
            status = "error"
        record, _ = self._start("run.finished", "Finish execution", self._root)
        if record["sequence"] > 9999:
            record["sequence"] = 9999
        record.update(
            duration_ms=(time.monotonic_ns() - started) // 1_000_000, status=status
        )
        self._append(
            record,
            {
                "dropped": self.dropped,
                "output": self._output,
                "payload_state": self._output_state,
            },
            terminal=True,
        )

    def function(self, name: str, call: Callable[[], T]) -> T:
        return self._call("function", name, call, {}, Capture())

    def tool(
        self,
        name: str,
        arguments: Mapping[str, Any],
        call: Callable[[], T],
        capture: Capture = Capture(),
    ) -> T:
        return self._call("tool.call", name, call, arguments, capture)

    def model_response(
        self,
        name: str,
        client: Responses[T],
        *,
        model: str,
        input: str,
        capture: Capture = Capture(),
    ) -> T:
        return self._call(
            "model.call",
            name,
            lambda: client.create(model=model, input=input, stream=False),
            {"model": model, "input": input},
            capture,
            project=lambda result: {
                "output_text": getattr(result, "output_text", None)
            },
        )

    def failure(self, name: str) -> None:
        self.failed = True
        record, _ = self._start("error", name, self._parent or self._root)
        record["status"] = "error"
        self._append(record, {"payload_state": "omitted"})

    def checkpoint(
        self, name: str, values: Mapping[str, Any], capture: Capture = Capture()
    ) -> None:
        record, _ = self._start("checkpoint", name, self._parent or self._root)
        data, state = capture_value(values, capture.result)
        self._append(record, {"result": data, "payload_state": state})

    def _call(
        self,
        kind: str,
        name: str,
        call: Callable[[], T],
        arguments: Mapping[str, Any],
        capture: Capture,
        *,
        project: Callable[[T], Any] | None = None,
    ) -> T:
        record, started = self._start(kind, name, self._parent or self._root)
        previous = self._parent
        self._parent = record["event_id"]
        arg, arg_state = capture_value(arguments, capture.arguments)
        info: dict[str, Any] = {"arguments": arg, "payload_state": arg_state}
        if kind in {"tool.call", "model.call"}:
            self._boundary += 1
            info.update(
                boundary_index=self._boundary, call_site=name[:120], adapter_version=1
            )
        try:
            result = call()
        except BaseException as error:
            record["status"] = "error"
            # Exception messages may hold credentials or raw provider content.
            info.update(error_type=type(error).__name__[:120], payload_state="omitted")
            raise
        else:
            try:
                output = project(result) if project else result
                captured, result_state = capture_value(output, capture.result)
                state = arg_state if arg_state == result_state else "redacted"
                if "truncated" in (arg_state, result_state):
                    state = "truncated"
                info.update(result=captured, payload_state=state)
                if kind == "model.call":
                    usage = getattr(result, "usage", None)
                    for field in ("input_tokens", "output_tokens"):
                        value = getattr(usage, field, None)
                        if type(value) is int and 0 <= value <= 10000000:
                            info[field] = value
            except Exception:
                info["payload_state"] = "omitted"
            return result
        finally:
            self._parent = previous
            record["duration_ms"] = (time.monotonic_ns() - started) // 1_000_000
            self._append(record, info)
