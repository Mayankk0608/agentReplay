import hashlib
import re
from typing import Any
from uuid import UUID

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from agentreplay_api.projects import EXPORTERS, audit, project_access
from agentreplay_api.security import Db, SignedIn, problem, rate_limit
from agentreplay_api.trace_models import ExecutionEvent, Run
from agentreplay_api.traces import canonical, event_scope, get_scoped_run, lock_run

router = APIRouter(tags=["replay"])


class Ineligible(ValueError):
    """Records a safe, user-visible eligibility reason."""


def prepare(db: Session, run: Run) -> dict[str, Any]:
    if run.coverage != "complete":
        raise Ineligible("Complete recording coverage is required.")
    if not run.source_revision or not re.fullmatch(
        r"[a-f0-9]{64}", run.source_revision
    ):
        raise Ineligible("The source file digest is unavailable.")
    rows = list(
        db.scalars(
            select(ExecutionEvent)
            .where(
                event_scope(run),
                ExecutionEvent.type.in_(
                    ("run.started", "run.finished", "tool.call", "model.call")
                ),
            )
            .order_by(ExecutionEvent.sequence)
            .limit(67)
        )
    )
    if len(rows) < 3 or len(rows) > 66:
        raise Ineligible("Strict replay supports between one and 64 recorded calls.")
    start, *calls, finish = rows
    if start.type != "run.started" or finish.type != "run.finished":
        raise Ineligible("The recording has incomplete execution boundaries.")
    if start.data.get("payload_state") != "captured" or not isinstance(
        start.data.get("input"), dict
    ):
        raise Ineligible("The original agent input was omitted or redacted.")
    if finish.data.get("payload_state") != "captured":
        raise Ineligible("The original agent output was omitted or redacted.")
    boundaries = []
    for index, call in enumerate(calls, 1):
        data = call.data
        if (
            call.status != "ok"
            or data.get("boundary_index") != index
            or data.get("adapter_version") != 1
            or data.get("payload_state") != "captured"
            or not isinstance(data.get("arguments"), dict)
            or "result" not in data
        ):
            raise Ineligible(
                f"Call {index} is incomplete or uses an unsupported boundary."
            )
        if call.type == "model.call" and (
            set(data["arguments"]) != {"model", "input"}
            or any(not isinstance(value, str) for value in data["arguments"].values())
            or not isinstance(data["result"], dict)
            or not isinstance(data["result"].get("output_text"), str)
        ):
            raise Ineligible(
                f"Model call {index} does not use the supported Responses adapter."
            )
        boundaries.append(
            {
                "index": index,
                "event_id": str(call.id),
                "kind": call.type,
                "site": data["call_site"],
                "arguments": data["arguments"],
                "result": data["result"],
            }
        )

    fixture = {
        "bundle_version": 1,
        "schema_version": 1,
        "adapter_version": 1,
        "run_id": str(run.id),
        "source_revision": run.source_revision,
        "agent_version": run.agent_version,
        "input": start.data["input"],
        "recorded_output": finish.data["output"],
        "recorded_outcome": run.outcome,
        "boundaries": boundaries,
    }
    encoded = canonical(fixture)
    if len(encoded) > 2 * 1024 * 1024:
        raise Ineligible("The bundle exceeds the local runner’s size limit.")
    return {"fixture": fixture, "sha256": hashlib.sha256(encoded).hexdigest()}


@router.get(
    "/projects/{project_id}/runs/{run_id}/replay-eligibility",
    operation_id="getReplayEligibility",
)
def eligibility(
    project_id: UUID, run_id: UUID, db: Db, actor: SignedIn
) -> dict[str, bool | str]:
    project, member = project_access(db, project_id, actor.user.id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    if member.role not in EXPORTERS:
        return {
            "eligible": False,
            "reason": "Your workspace role cannot export a replay bundle.",
        }
    try:
        prepare(db, run)
    except Ineligible as error:
        return {"eligible": False, "reason": str(error)}
    return {
        "eligible": True,
        "reason": "This recording can be prepared for strict local replay.",
    }


@router.get(
    "/projects/{project_id}/runs/{run_id}/replay-bundle",
    operation_id="exportReplayBundle",
)
def export_bundle(
    project_id: UUID, run_id: UUID, db: Db, actor: SignedIn
) -> JSONResponse:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS, lock=True)
    rate_limit(db, f"bundle:{actor.user.id}", 15)
    lock_run(db, project.workspace_id, project_id, run_id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    try:
        bundle = prepare(db, run)
    except Ineligible as error:
        problem(409, "replay_ineligible", str(error))
    audit(db, "bundle.exported", project.workspace_id, actor.user.id, run_id)
    db.commit()
    return JSONResponse(
        bundle,
        headers={
            "Content-Disposition": f'attachment; filename="replay-{run_id}.json"',
            "X-Content-Type-Options": "nosniff",
        },
    )
