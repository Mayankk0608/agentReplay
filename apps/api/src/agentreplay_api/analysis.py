from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StrictBool, StrictInt, StringConstraints
from sqlalchemy import select

from agentreplay_api.analysis_models import (
    DiagnosticResult,
    RegressionSuite,
    RegressionTest,
)
from agentreplay_api.projects import EXPORTERS, Name, Payload, audit, project_access
from agentreplay_api.replay import Ineligible, prepare
from agentreplay_api.security import Db, Editor, SignedIn, now, problem, rate_limit
from agentreplay_api.trace_models import ExecutionEvent
from agentreplay_api.traces import event_scope, get_scoped_run, lock_run

router = APIRouter(tags=["diagnostics", "regression"])
ANALYZER = "deterministic-v1"
Target = Annotated[
    str, StringConstraints(min_length=1, max_length=120, pattern=r"^[a-zA-Z0-9_.:-]+$")
]


class Assertion(Payload):
    kind: Literal["output_equals", "tool_used", "tool_forbidden"]
    field: Target
    value: (
        StrictBool
        | StrictInt
        | Annotated[str, StringConstraints(max_length=120)]
        | None
    ) = None


class NewSuite(Payload):
    name: Name
    assertions: Annotated[list[Assertion], Field(min_length=1, max_length=12)]
    approved: Literal[True]


class SuiteInfo(BaseModel):
    id: UUID
    run_id: UUID
    name: str
    fixture_digest: str


def suite_info(suite: RegressionSuite) -> SuiteInfo:
    return SuiteInfo.model_validate(suite, from_attributes=True)


def finding(
    category: str, severity: str, message: str, events: list[ExecutionEvent]
) -> dict[str, Any]:
    return {
        "category": category,
        "severity": severity,
        "summary": message,
        "verification": "verified",
        "evidence": [str(event.id) for event in events],
    }


def analyze(rows: list[ExecutionEvent]) -> list[dict[str, Any]]:
    findings = [
        finding(
            "boundary_failure",
            "high",
            "A recorded tool or model boundary failed.",
            [event],
        )
        for event in rows
        if event.type in {"tool.call", "model.call", "retrieval"}
        and event.status == "error"
    ][:12]
    orders = [
        event
        for event in rows
        if event.type == "tool.call" and event.data.get("call_site") == "refund.order"
    ]
    policies = [
        event
        for event in rows
        if event.type == "tool.call" and event.data.get("call_site") == "refund.policy"
    ]
    finishes = [event for event in rows if event.type == "run.finished"]
    if len(orders) == len(policies) == len(finishes) == 1:
        order, policy, finish = orders[0], policies[0], finishes[0]
        order_data, policy_data, output = (
            order.data.get("result"),
            policy.data.get("result"),
            finish.data.get("output"),
        )
        if (
            order.data.get("payload_state")
            == policy.data.get("payload_state")
            == finish.data.get("payload_state")
            == "captured"
            and isinstance(order_data, dict)
            and isinstance(policy_data, dict)
            and isinstance(output, dict)
        ):
            age, window, eligible = (
                order_data.get("order_age_days"),
                policy_data.get("window_days"),
                output.get("eligible"),
            )
            if (
                type(age) is int
                and type(window) is int
                and 0 <= age <= 36500
                and 0 <= window <= 36500
                and isinstance(eligible, bool)
                and eligible != (age <= window)
            ):
                findings.append(
                    finding(
                        "eligibility_mismatch",
                        "high",
                        "The recorded refund decision contradicts the recorded order age and policy window.",
                        [order, policy, finish],
                    )
                )
    return findings


@router.get(
    "/projects/{project_id}/runs/{run_id}/findings", operation_id="getRunFindings"
)
def findings(project_id: UUID, run_id: UUID, db: Db, actor: SignedIn) -> dict[str, Any]:
    project, _ = project_access(db, project_id, actor.user.id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    result = db.get(DiagnosticResult, (run.workspace_id, project_id, run_id, ANALYZER))
    if not result:
        return {"status": "not_analyzed", "findings": []}
    return {
        "status": "complete" if run.event_count == result.event_count else "stale",
        "analyzer": ANALYZER,
        "findings": result.findings,
    }


@router.post(
    "/projects/{project_id}/runs/{run_id}/diagnostics", operation_id="analyzeRun"
)
def run_analysis(
    project_id: UUID, run_id: UUID, db: Db, actor: Editor
) -> dict[str, Any]:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS, lock=True)
    rate_limit(db, f"diagnostics:{actor.user.id}", 20)
    lock_run(db, project.workspace_id, project_id, run_id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    if run.event_count > 500:
        problem(
            422,
            "diagnostic_limit",
            "Local diagnostics support up to 500 events per run.",
        )
    result = db.get(DiagnosticResult, (run.workspace_id, project_id, run_id, ANALYZER))
    if not result or result.event_count != run.event_count:
        rows = list(
            db.scalars(
                select(ExecutionEvent)
                .where(event_scope(run))
                .order_by(ExecutionEvent.sequence)
                .limit(500)
            )
        )
        evidence = analyze(rows)
        if result is None:
            result = DiagnosticResult(
                workspace_id=run.workspace_id,
                project_id=project_id,
                run_id=run_id,
                analyzer=ANALYZER,
                event_count=run.event_count,
                findings=evidence,
            )
            db.add(result)
        else:
            result.event_count, result.findings, result.completed_at = (
                run.event_count,
                evidence,
                now(),
            )
        audit(db, "diagnostics.completed", project.workspace_id, actor.user.id, run.id)
    db.commit()
    return {"status": "complete", "analyzer": ANALYZER, "findings": result.findings}


@router.get(
    "/projects/{project_id}/regression-suites", operation_id="listRegressionSuites"
)
def list_suites(project_id: UUID, db: Db, actor: SignedIn) -> list[SuiteInfo]:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS)
    return [
        suite_info(item)
        for item in db.scalars(
            select(RegressionSuite)
            .where(
                RegressionSuite.workspace_id == project.workspace_id,
                RegressionSuite.project_id == project_id,
            )
            .order_by(RegressionSuite.created_at.desc(), RegressionSuite.id)
            .limit(100)
        )
    ]


@router.post(
    "/projects/{project_id}/runs/{run_id}/regression-suites",
    status_code=201,
    operation_id="approveRegressionSuite",
)
def create_suite(
    project_id: UUID, run_id: UUID, payload: NewSuite, db: Db, actor: Editor
) -> SuiteInfo:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS, lock=True)
    rate_limit(db, f"suite:{actor.user.id}", 20)
    lock_run(db, project.workspace_id, project_id, run_id)
    run = get_scoped_run(db, project.workspace_id, project_id, run_id)
    try:
        fixture = prepare(db, run)
    except Ineligible as error:
        problem(409, "replay_ineligible", str(error))
    identities = {(rule.kind, rule.field) for rule in payload.assertions}
    if len(identities) != len(payload.assertions) or any(
        rule.kind != "output_equals" and rule.value is not None
        for rule in payload.assertions
    ):
        problem(
            422, "invalid_assertions", "Review duplicate or unsupported assertions."
        )
    assertions = [rule.model_dump(mode="json") for rule in payload.assertions]
    existing = db.scalar(
        select(RegressionSuite).where(
            RegressionSuite.workspace_id == project.workspace_id,
            RegressionSuite.project_id == project_id,
            RegressionSuite.run_id == run_id,
            RegressionSuite.name == payload.name,
        )
    )
    if existing:
        prior = db.scalar(
            select(RegressionTest).where(
                RegressionTest.workspace_id == existing.workspace_id,
                RegressionTest.project_id == project_id,
                RegressionTest.suite_id == existing.id,
            )
        )
        if prior and prior.assertions == assertions:
            return suite_info(existing)
        problem(
            409,
            "suite_name_exists",
            "Choose a new name for the changed regression assertions.",
        )
    suite = RegressionSuite(
        id=uuid4(),
        workspace_id=project.workspace_id,
        project_id=project_id,
        run_id=run_id,
        name=payload.name,
        fixture_digest=fixture["sha256"],
        approved_by=actor.user.id,
    )
    db.add(suite)
    db.add(
        RegressionTest(
            workspace_id=project.workspace_id,
            project_id=project_id,
            suite_id=suite.id,
            assertions=assertions,
        )
    )
    audit(db, "regression.approved", project.workspace_id, actor.user.id, suite.id)
    db.commit()
    return suite_info(suite)


@router.get(
    "/projects/{project_id}/regression-suites/{suite_id}/download",
    operation_id="exportRegressionSuite",
)
def export_suite(
    project_id: UUID, suite_id: UUID, db: Db, actor: SignedIn
) -> JSONResponse:
    project, _ = project_access(db, project_id, actor.user.id, EXPORTERS, lock=True)
    rate_limit(db, f"suite-export:{actor.user.id}", 20)
    suite = db.get(RegressionSuite, (project.workspace_id, project_id, suite_id))
    if not suite:
        problem(404, "suite_not_found", "Regression suite not found.")
    run = get_scoped_run(db, project.workspace_id, project_id, suite.run_id)
    case = db.scalar(
        select(RegressionTest).where(
            RegressionTest.workspace_id == project.workspace_id,
            RegressionTest.project_id == project_id,
            RegressionTest.suite_id == suite_id,
        )
    )
    try:
        fixture = prepare(db, run)
    except Ineligible as error:
        problem(409, "replay_ineligible", str(error))
    if not case or suite.fixture_digest != fixture["sha256"]:
        problem(
            409,
            "fixture_changed",
            "Review the changed recording before exporting a regression suite.",
        )
    output = {
        "suite_version": 1,
        "suite_id": str(suite.id),
        "cases": [
            {
                "id": str(case.id),
                "revision": case.revision,
                "fixture": fixture,
                "assertions": case.assertions,
            }
        ],
    }
    audit(db, "regression.exported", project.workspace_id, actor.user.id, suite.id)
    db.commit()
    return JSONResponse(
        output,
        headers={
            "Content-Disposition": f'attachment; filename="regression-{suite_id}.json"',
            "X-Content-Type-Options": "nosniff",
        },
    )
