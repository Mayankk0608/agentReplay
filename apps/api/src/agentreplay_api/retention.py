"""Bounded, explicit maintenance for recorded traces."""

import argparse
import json
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from agentreplay_api.database import create_database_engine
from agentreplay_api.security import now
from agentreplay_api.trace_models import DeletedRun, Run
from agentreplay_api.traces import DeliveryWindow, lock_run


def retention(
    db: Session, at: datetime, days: int, limit: int, *, apply: bool
) -> dict[str, int | bool]:
    cutoff = at - timedelta(days=days)
    candidates = db.execute(
        select(Run.workspace_id, Run.project_id, Run.id)
        .where(Run.created_at < cutoff)
        .order_by(Run.created_at, Run.workspace_id, Run.project_id, Run.id)
        .limit(limit)
    ).all()
    if not apply:
        return {
            "applied": False,
            "eligible_in_batch": len(candidates),
            "deleted_runs": 0,
        }

    deleted = 0
    for workspace_id, project_id, run_id in candidates:
        lock_run(db, workspace_id, project_id, run_id)
        run = db.get(Run, (workspace_id, project_id, run_id))
        if run is None or run.created_at >= cutoff:
            continue
        tombstone = db.get(DeletedRun, (workspace_id, project_id, run_id))
        if tombstone:
            tombstone.expires_at = at + DeliveryWindow
        else:
            db.add(
                DeletedRun(
                    workspace_id=workspace_id,
                    project_id=project_id,
                    id=run_id,
                    expires_at=at + DeliveryWindow,
                )
            )
        db.delete(run)
        deleted += 1
    expired = db.scalars(
        select(DeletedRun)
        .where(DeletedRun.expires_at <= at)
        .order_by(
            DeletedRun.expires_at,
            DeletedRun.workspace_id,
            DeletedRun.project_id,
            DeletedRun.id,
        )
        .limit(limit)
        .with_for_update(skip_locked=True)
    )
    for item in expired:
        db.delete(item)
    db.commit()
    return {
        "applied": True,
        "eligible_in_batch": len(candidates),
        "deleted_runs": deleted,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--keep-days", type=int, required=True)
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not 7 <= args.keep_days <= 3650 or not 1 <= args.limit <= 100:
        parser.error("Choose 7 to 3650 retention days and a batch size of 1 to 100.")
    engine = create_database_engine()
    try:
        with Session(engine) as db:
            print(
                json.dumps(
                    retention(db, now(), args.keep_days, args.limit, apply=args.apply)
                )
            )
    finally:
        engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
