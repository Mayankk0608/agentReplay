from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKeyConstraint, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from agentreplay_api.database import Base


class DiagnosticResult(Base):
    __tablename__ = "diagnostic_results"
    __table_args__ = (
        ForeignKeyConstraint(
            ["workspace_id", "project_id", "run_id"],
            ["runs.workspace_id", "runs.project_id", "runs.id"],
            ondelete="CASCADE",
        ),
    )

    workspace_id: Mapped[UUID] = mapped_column(primary_key=True)
    project_id: Mapped[UUID] = mapped_column(primary_key=True)
    run_id: Mapped[UUID] = mapped_column(primary_key=True)
    analyzer: Mapped[str] = mapped_column(String(32), primary_key=True)
    event_count: Mapped[int]
    findings: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    completed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class RegressionSuite(Base):
    __tablename__ = "regression_suites"
    __table_args__ = (
        ForeignKeyConstraint(
            ["workspace_id", "project_id", "run_id"],
            ["runs.workspace_id", "runs.project_id", "runs.id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint(
            "workspace_id", "project_id", "run_id", "name", name="uq_suite_run_name"
        ),
    )

    workspace_id: Mapped[UUID] = mapped_column(primary_key=True)
    project_id: Mapped[UUID] = mapped_column(primary_key=True)
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    run_id: Mapped[UUID]
    name: Mapped[str] = mapped_column(String(80))
    fixture_digest: Mapped[str] = mapped_column(String(64))
    approved_by: Mapped[UUID]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class RegressionTest(Base):
    __tablename__ = "regression_tests"
    __table_args__ = (
        ForeignKeyConstraint(
            ["workspace_id", "project_id", "suite_id"],
            [
                "regression_suites.workspace_id",
                "regression_suites.project_id",
                "regression_suites.id",
            ],
            ondelete="CASCADE",
        ),
    )

    workspace_id: Mapped[UUID] = mapped_column(primary_key=True)
    project_id: Mapped[UUID] = mapped_column(primary_key=True)
    suite_id: Mapped[UUID] = mapped_column(primary_key=True)
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    revision: Mapped[int] = mapped_column(default=1)
    assertions: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
