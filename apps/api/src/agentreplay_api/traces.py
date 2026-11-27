import base64
import hashlib
import hmac
import json
import re
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any, Literal, NamedTuple
from uuid import UUID

from fastapi import APIRouter, Query, Response
from fastapi.responses import JSONResponse
from pydantic import (
    BaseModel,
    Field,
    StringConstraints,
    ValidationError,
    field_validator,
)
from sqlalchemy import func, or_, select, text, tuple_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from agentreplay_api.projects import (
    EXPORTERS,
    MANAGERS,
    Bearer,
    Payload,
    audit,
    authorize_key,
    project_access,
)
from agentreplay_api.security import (
    AuthConfig,
    Config,
    Db,
    Editor,
    SignedIn,
    expiring_in,
    now,
    problem,
    rate_limit,
)
from agentreplay_api.trace_models import (
    Agent,
    AgentVersion,
    DeletedRun,
    ExecutionEvent,
    Run,
)

router = APIRouter(tags=["traces"])
SAFE_FIELD = re.compile(
    r"password|passwd|secret|token|authorization|credential|api.?key|cookie|e.?mail|phone|ssn",
    re.IGNORECASE,
)
Name = Annotated[str, StringConstraints(min_length=1, max_length=120)]
State = Literal["captured", "omitted", "redacted", "truncated"]
Kind = Literal[
    "run.started",
    "run.finished",
    "function",
    "tool.call",
    "model.call",
    "retrieval",
    "checkpoint",
    "error",
]
DeliveryWindow = timedelta(days=7)


class Event(Payload):
    event_id: UUID
    parent_event_id: UUID | None = None
    sequence: Annotated[int, Field(strict=True, ge=0, lt=10000)]
    type: Kind
    name: Name
    occurred_at: datetime
    duration_ms: Annotated[int, Field(strict=True, ge=0, le=86400000)]
    status: Literal["ok", "error", "warning"]
    data: dict[str, Any]

    @field_validator("occurred_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.utcoffset() is None:
            raise ValueError("Timestamp must include timezone")
        return value.astimezone(UTC)


class StartData(Payload):
    agent: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    version: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    environment: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    source_revision: (
        Annotated[str, StringConstraints(min_length=1, max_length=100)] | None
    ) = None
    input: Any = None
    payload_state: State = "omitted"


class EndData(Payload):
    dropped: bool
    output: Any = None
    payload_state: State = "omitted"


class SpanData(Payload):
    arguments: Any = None
    result: Any = None
    error_type: Name | None = None
    payload_state: State = "omitted"


class BoundaryData(SpanData):
    call_site: Name
    boundary_index: Annotated[int, Field(strict=True, ge=1, le=10000)]
    adapter_version: Literal[1]
    input_tokens: Annotated[int, Field(strict=True, ge=0, le=10000000)] | None = None
    output_tokens: Annotated[int, Field(strict=True, ge=0, le=10000000)] | None = None


class Events(Payload):
    schema_version: Literal[1]
    events: Annotated[list[Event], Field(min_length=1, max_length=100)]


class Receipt(BaseModel):
    accepted: int
    duplicate: int
    coverage: str


class RunInfo(BaseModel):
    id: UUID
    agent_name: str | None
    agent_version: str | None
    source_revision: str | None
    environment: str | None
    created_at: datetime
    coverage: str
    coverage_reason: str | None
    outcome: str | None
    duration_ms: int | None
    event_count: int
    source: str


class RunPage(BaseModel):
    runs: list[RunInfo]
    cursor: str | None


class RunActivity(BaseModel):
    date: date
    total: int = 0
    failed: int = 0


class ProjectActivity(BaseModel):
    window_days: int
    total: int
    failed: int
    succeeded: int
    warnings: int
    timed_runs: int
    average_duration_ms: float | None
    last_recording_at: datetime | None
    days: list[RunActivity]


class EventInfo(BaseModel):
    event_id: UUID
    parent_event_id: UUID | None
    sequence: int
    type: str
    name: str
    occurred_at: datetime
    duration_ms: int
    status: str
    payload_state: str


class Pointer(NamedTuple):
    id: UUID
    sequence: int
    parent: UUID | None
    digest: str


def canonical(value: Any) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()


def bounded_payload(value: Any, depth: int = 0) -> None:
    if depth > 8:
        problem(422, "payload_depth", "Captured data is nested too deeply.")
    if isinstance(value, dict):
        if len(value) > 40:
            problem(422, "payload_fields", "Captured data contains too many fields.")
        for key, item in value.items():
            if len(key) > 80 or SAFE_FIELD.search(key):
                problem(
                    422, "capture_policy", "Captured data contains a restricted field."
                )
            bounded_payload(item, depth + 1)
    elif isinstance(value, list):
        if len(value) > 64:
            problem(422, "payload_items", "Captured data contains too many items.")
        for item in value:
            bounded_payload(item, depth + 1)
    elif isinstance(value, str) and len(value) > 2048:
        problem(422, "payload_string", "A captured string is too long.")


def normalize(event: Event, at: datetime) -> str:
    if event.occurred_at > at + timedelta(minutes=5):
        problem(422, "invalid_event_time", "Event time is too far in the future.")
    if (event.sequence == 0) != (event.type == "run.started") or (
        event.parent_event_id is None
    ) != (event.type == "run.started"):
        problem(
            422,
            "invalid_event_structure",
            "Each run starts at sequence zero. Other events require a parent.",
        )
    if event.parent_event_id == event.event_id:
        problem(422, "invalid_parent", "An event cannot be its own parent.")
    model: type[Payload] = SpanData
    if event.type == "run.started":
        model = StartData
    elif event.type == "run.finished":
        model = EndData
    elif event.type in {"tool.call", "model.call"}:
        model = BoundaryData
    try:
        event.data = model.model_validate(event.data).model_dump(mode="json")
        for field in ("arguments", "result", "input", "output"):
            if field in event.data:
                if (
                    event.data.get("payload_state") == "omitted"
                    and event.data[field] is not None
                ):
                    problem(
                        422,
                        "capture_policy",
                        "Omitted fields cannot contain captured data.",
                    )
                bounded_payload(event.data[field])
        content = canonical(event.model_dump(mode="json"))
    except (ValidationError, ValueError, TypeError, OverflowError, RecursionError):
        problem(422, "invalid_event", "An event does not match the capture contract.")
    if len(content) > 32768:
        problem(413, "event_too_large", "A single event is too large.")
    return hashlib.sha256(content).hexdigest()


def lock_run(db: Session, workspace_id: UUID, project_id: UUID, run_id: UUID) -> None:
    scope = workspace_id.bytes + project_id.bytes + run_id.bytes
    lock = int.from_bytes(hashlib.sha256(scope).digest()[:8], "big", signed=True)
    db.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": lock})


def event_scope(run: Run) -> Any:
    return (
        (ExecutionEvent.workspace_id == run.workspace_id)
        & (ExecutionEvent.project_id == run.project_id)
        & (ExecutionEvent.run_id == run.id)
    )


def started(db: Session, run: Run, data: dict[str, Any]) -> None:
    create = insert(Agent).values(
        workspace_id=run.workspace_id, project_id=run.project_id, name=data["agent"]
    )
    agent_id = db.scalar(
        create.on_conflict_do_update(
            constraint="uq_agent_name", set_={"name": create.excluded.name}
        ).returning(Agent.id)
    )
    db.execute(
        insert(AgentVersion)
        .values(
            workspace_id=run.workspace_id,
            project_id=run.project_id,
            agent_id=agent_id,
            version=data["version"],
        )
        .on_conflict_do_nothing()
    )
    run.agent_id, run.agent_name, run.agent_version = (
        agent_id,
        data["agent"],
        data["version"],
    )
    run.environment, run.source_revision = data["environment"], data["source_revision"]


@router.post(
    "/projects/{project_id}/runs/{run_id}/events:batch", operation_id="ingestEvents"
)
def ingest(
    project_id: UUID,
    run_id: UUID,
    body: Events,
    db: Db,
    config: Config,
    authorization: Bearer = "",
) -> Receipt:
    key = authorize_key(db, config, project_id, authorization)
    rate_limit(db, f"ingest:{key.id}", 600)
    at = now()
    lock_run(db, key.workspace_id, project_id, run_id)
    scope = (key.workspace_id, project_id, run_id)
    tombstone = db.get(DeletedRun, scope)
    if tombstone and tombstone.expires_at > at:
        problem(409, "run_deleted", "This run was deleted.")
    run = db.get(Run, scope)
    if run is None:
        run = Run(workspace_id=key.workspace_id, project_id=project_id, id=run_id)
        db.add(run)
        db.flush()

    pointers = [
        Pointer(*row)
        for row in db.execute(
            select(
                ExecutionEvent.id,
                ExecutionEvent.sequence,
                ExecutionEvent.parent_event_id,
                ExecutionEvent.content_digest,
            ).where(event_scope(run))
        )
    ]
    by_id = {item.id: item for item in pointers}
    by_sequence = {item.sequence for item in pointers}
    accepted: list[tuple[Event, str]] = []
    duplicates = 0
    terminal = run.finish_sequence
    for event in body.events:
        digest = normalize(event, at)
        existing = by_id.get(event.event_id)
        if existing is not None and existing.digest == digest:
            duplicates += 1
            continue
        if existing is not None or event.sequence in by_sequence:
            problem(
                409,
                "event_conflict",
                "An event ID or sequence conflicts with an earlier event.",
            )
        if run.coverage == "complete":
            problem(409, "run_sealed", "This recording has been sealed.")
        if event.occurred_at < at - DeliveryWindow:
            problem(422, "delivery_expired", "An event is outside the delivery window.")
        if event.type == "run.finished":
            if terminal is not None:
                problem(
                    409,
                    "terminal_conflict",
                    "The recording already contains a finish event.",
                )
            terminal = event.sequence
        by_id[event.event_id] = Pointer(
            event.event_id, event.sequence, event.parent_event_id, digest
        )
        by_sequence.add(event.sequence)
        accepted.append((event, digest))

    if terminal is not None and max(by_sequence) > terminal:
        problem(409, "terminal_conflict", "An event follows the final sequence.")
    missing_parent = False
    for pointer in by_id.values():
        if pointer.parent is None:
            continue
        parent = by_id.get(pointer.parent)
        if parent is None:
            missing_parent = True
        elif parent.sequence >= pointer.sequence:
            problem(
                409,
                "parent_conflict",
                "An event parent must precede the event in the same run.",
            )

    for event, digest in accepted:
        db.add(
            ExecutionEvent(
                workspace_id=run.workspace_id,
                project_id=project_id,
                run_id=run_id,
                id=event.event_id,
                sequence=event.sequence,
                parent_event_id=event.parent_event_id,
                type=event.type,
                name=event.name,
                occurred_at=event.occurred_at,
                duration_ms=event.duration_ms,
                status=event.status,
                data=event.data,
                content_digest=digest,
            )
        )
        if event.type == "run.started":
            started(db, run, event.data)
        if event.type == "run.finished":
            run.finish_sequence = event.sequence
            run.outcome, run.duration_ms = event.status, event.duration_ms
            if event.data["dropped"]:
                run.coverage_reason = "sdk_dropped_events"
    if accepted:
        run.updated_at = at
        run.event_count = len(by_id)
        if terminal is not None:
            if run.coverage_reason == "sdk_dropped_events":
                run.coverage = "partial"
            elif (
                len(by_sequence) != terminal + 1
                or missing_parent
                or run.agent_id is None
            ):
                run.coverage, run.coverage_reason = "partial", "missing_events"
            else:
                run.coverage, run.coverage_reason = "complete", None
    db.commit()
    return Receipt(accepted=len(accepted), duplicate=duplicates, coverage=run.coverage)


def info(run: Run) -> RunInfo:
    result = RunInfo.model_validate(run, from_attributes=True)
    if run.coverage == "recording" and run.updated_at < now() - timedelta(minutes=15):
        result.coverage, result.coverage_reason = "partial", "recording_timeout"
    return result


def get_scoped_run(
    db: Session, workspace_id: UUID, project_id: UUID, run_id: UUID
) -> Run:
    run = db.get(Run, (workspace_id, project_id, run_id))
    if run is None:
        problem(404, "run_not_found", "Run not found.")
    return run


def cursor_scope(
    workspace_id: UUID,
    project_id: UUID,
    search: str,
    outcome: str,
    environment: str,
    order: str,
) -> str:
    scope = [str(workspace_id), str(project_id), search, outcome]
    if environment or order != "newest":
        scope.extend([environment, order])
    return json.dumps(scope, separators=(",", ":"))


def encode_cursor(config: AuthConfig, scope: str, run: Run) -> str:
    value = (
        base64.urlsafe_b64encode(canonical([run.created_at.isoformat(), str(run.id)]))
        .decode()
        .rstrip("=")
    )
    return f"{value}.{config.digest('run-cursor', scope + value)}"


def read_cursor(config: AuthConfig, scope: str, cursor: str) -> tuple[datetime, UUID]:
    try:
        body, signature = cursor.split(".")
        if not hmac.compare_digest(
            config.digest("run-cursor", scope + body), signature
        ):
            raise ValueError("Invalid cursor signature")
        date, raw_id = json.loads(
            base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))
        )
        return datetime.fromisoformat(date), UUID(raw_id)
    except (ValueError, TypeError, UnicodeError):
        problem(422, "invalid_cursor", "The cursor does not match this view.")


@router.get("/projects/{project_id}/runs", operation_id="listRuns")
def list_runs(
    project_id: UUID,
    db: Db,
    actor: SignedIn,
    config: Config,
    cursor: Annotated[str, Query(max_length=256)] = "",
    query: Annotated[str, Query(max_length=80)] = "",
    outcome: Literal["ok", "error", "warning", ""] = "",
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    environment: Annotated[str, Query(max_length=40)] = "",
    order: Literal["newest", "oldest"] = "newest",
) -> RunPage:
    project, _ = project_access(db, project_id, actor.user.id)
    conditions = [
        Run.workspace_id == project.workspace_id,
        Run.project_id == project.id,
    ]
    if query:
        agent_search = Run.agent_name.icontains(query, autoescape=True)
        try:
            run_id = UUID(query)
        except ValueError:
            conditions.append(agent_search)
        else:
            conditions.append(or_(agent_search, Run.id == run_id))
    if outcome:
        conditions.append(Run.outcome == outcome)
    if environment:
        conditions.append(Run.environment == environment)
    scope = cursor_scope(
        project.workspace_id, project_id, query, outcome, environment, order
    )
    if cursor:
        position = read_cursor(config, scope, cursor)
        ordering = tuple_(Run.created_at, Run.id)
        conditions.append(
            ordering > position if order == "oldest" else ordering < position
        )
    sort = (
        (Run.created_at.asc(), Run.id.asc())
        if order == "oldest"
        else (Run.created_at.desc(), Run.id.desc())
    )
    runs = list(
        db.scalars(select(Run).where(*conditions).order_by(*sort).limit(limit + 1))
    )
    return RunPage(
        runs=[info(run) for run in runs[:limit]],
        cursor=encode_cursor(config, scope, runs[limit - 1])
        if len(runs) > limit
        else None,
    )


@router.get("/projects/{project_id}/activity", operation_id="getProjectActivity")
def project_activity(
    project_id: UUID,
    db: Db,
    actor: SignedIn,
    days: Annotated[int, Query(ge=1, le=30)] = 7,
) -> ProjectActivity:
    project, _ = project_access(db, project_id, actor.user.id)
    end = now().astimezone(UTC)
    start = end.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(
        days=days - 1
    )
    bucket = func.date_trunc("day", Run.created_at, "UTC")
    rows = db.execute(
        select(
            bucket,
            func.count(),
            func.count().filter(Run.outcome == "error"),
            func.count().filter(Run.outcome == "ok"),
            func.count().filter(Run.outcome == "warning"),
            func.count(Run.duration_ms),
            func.coalesce(func.sum(Run.duration_ms), 0),
        )
        .where(
            Run.workspace_id == project.workspace_id,
            Run.project_id == project.id,
            Run.created_at >= start,
            Run.created_at <= end,
        )
        .group_by(bucket)
    )
    activity = {
        (start + timedelta(days=offset)).date(): RunActivity(
            date=(start + timedelta(days=offset)).date()
        )
        for offset in range(days)
    }
    succeeded = warnings = timed_runs = duration = 0
    for recorded_at, total, failed, passed, warned, timed, milliseconds in rows:
        day = activity[recorded_at.astimezone(UTC).date()]
        day.total, day.failed = total, failed
        succeeded += passed
        warnings += warned
        timed_runs += timed
        duration += milliseconds
    last_recording = db.scalar(
        select(Run.created_at)
        .where(Run.workspace_id == project.workspace_id, Run.project_id == project.id)
        .order_by(Run.created_at.desc(), Run.id.desc())
        .limit(1)
    )
    return ProjectActivity(
        window_days=days,
        total=sum(day.total for day in activity.values()),
        failed=sum(day.failed for day in activity.values()),
        succeeded=succeeded,
        warnings=warnings,
        timed_runs=timed_runs,
        average_duration_ms=round(duration / timed_runs, 1) if timed_runs else None,
        last_recording_at=last_recording,
        days=list(activity.values()),
    )


@router.get("/projects/{project_id}/runs/{run_id}", operation_id="getRun")
def run_detail(project_id: UUID, run_id: UUID, db: Db, actor: SignedIn) -> RunInfo:
    project, _ = project_access(db, project_id, actor.user.id)
    return info(get_scoped_run(db, project.workspace_id, project_id, run_id))


def event_info(event: ExecutionEvent) -> EventInfo:
    return EventInfo(
        event_id=event.id,
        parent_event_id=event.parent_event_id,
        sequence=event.sequence,
        type=event.type,
        name=event.name,
        occurred_at=event.occurred_at,
        duration_ms=event.duration_ms,
        status=event.status,
        payload_state=str(event.data.get("payload_state", "omitted")),
    )


@router.get("/projects/{project_id}/runs/{run_id}/events", operation_id="listRunEvents")
def events(
    project_id: UUID,
    run_id: UUID,
    db: Db,
    actor: SignedIn,
    after: Annotated[int, Query(ge=-1, lt=10000)] = -1,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> list[EventInfo]:
    project, _ = project_access(db, project_id, actor.user.id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    return [
        event_info(event)
        for event in db.scalars(
            select(ExecutionEvent)
            .where(event_scope(run), ExecutionEvent.sequence > after)
            .order_by(ExecutionEvent.sequence)
            .limit(limit)
        )
    ]


def event_payload(event: ExecutionEvent) -> dict[str, Any]:
    return {**event_info(event).model_dump(mode="json"), "data": event.data}


@router.get(
    "/projects/{project_id}/runs/{run_id}/events/{event_id}", operation_id="getEvent"
)
def event_detail(
    project_id: UUID, run_id: UUID, event_id: UUID, db: Db, actor: SignedIn
) -> dict[str, Any]:
    project, _ = project_access(db, project_id, actor.user.id)
    event = db.get(ExecutionEvent, (project.workspace_id, project_id, run_id, event_id))
    if event is None:
        problem(404, "event_not_found", "Event not found.")
    return event_payload(event)


@router.get("/projects/{project_id}/runs/{run_id}/export", operation_id="exportRun")
def export_run(project_id: UUID, run_id: UUID, db: Db, actor: SignedIn) -> JSONResponse:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS, lock=True)
    rate_limit(db, f"export:{actor.user.id}", 15)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    lock_run(db, project.workspace_id, project_id, run_id)
    events = []
    size = 0
    for event in db.scalars(
        select(ExecutionEvent).where(event_scope(run)).order_by(ExecutionEvent.sequence)
    ):
        item = event_payload(event)
        size += len(canonical(item))
        if size > 8 * 1024 * 1024:
            problem(
                413, "export_too_large", "This run is too large to export in one file."
            )
        events.append(item)
    audit(db, "run.exported", project.workspace_id, actor.user.id, run_id)
    db.commit()
    return JSONResponse(
        {
            "schema_version": 1,
            "run": info(run).model_dump(mode="json"),
            "events": events,
        },
        headers={
            "Content-Disposition": f'attachment; filename="run-{run_id}.json"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete(
    "/projects/{project_id}/runs/{run_id}", status_code=204, operation_id="deleteRun"
)
def delete_run(project_id: UUID, run_id: UUID, db: Db, actor: Editor) -> Response:
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    lock_run(db, project.workspace_id, project_id, run_id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    scope = (run.workspace_id, run.project_id, run.id)
    existing = db.get(DeletedRun, scope)
    if existing:
        existing.expires_at = expiring_in(int(DeliveryWindow.total_seconds()))
    else:
        db.add(
            DeletedRun(
                workspace_id=run.workspace_id,
                project_id=project.id,
                id=run_id,
                expires_at=expiring_in(int(DeliveryWindow.total_seconds())),
            )
        )
    audit(db, "run.deleted", project.workspace_id, actor.user.id, run.id)
    db.delete(run)
    db.commit()
    return Response(status_code=204)
