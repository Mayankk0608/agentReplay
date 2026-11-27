"""Add scoped execution recordings."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_recordings"
down_revision = "0002_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agents",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id"],
            ["projects.workspace_id", "projects.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "id"),
        sa.UniqueConstraint("workspace_id", "project_id", "name", name="uq_agent_name"),
    )
    op.create_table(
        "deleted_runs",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id"],
            ["projects.workspace_id", "projects.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "id"),
    )
    op.create_index(
        "ix_deleted_runs_expires", "deleted_runs", ["expires_at"], unique=False
    )
    op.create_table(
        "agent_versions",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("agent_id", sa.Uuid(), nullable=False),
        sa.Column("version", sa.String(length=80), nullable=False),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "agent_id"],
            ["agents.workspace_id", "agents.project_id", "agents.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "agent_id", "version"),
    )
    op.create_table(
        "runs",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("agent_id", sa.Uuid(), nullable=True),
        sa.Column("agent_name", sa.String(length=80), nullable=True),
        sa.Column("agent_version", sa.String(length=80), nullable=True),
        sa.Column("source_revision", sa.String(length=100), nullable=True),
        sa.Column("environment", sa.String(length=40), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("coverage", sa.String(length=9), nullable=False),
        sa.Column("coverage_reason", sa.String(length=40), nullable=True),
        sa.Column("outcome", sa.String(length=8), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("finish_sequence", sa.Integer(), nullable=True),
        sa.Column("event_count", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=12), nullable=False),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "agent_id", "agent_version"],
            [
                "agent_versions.workspace_id",
                "agent_versions.project_id",
                "agent_versions.agent_id",
                "agent_versions.version",
            ],
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id"],
            ["projects.workspace_id", "projects.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "id"),
    )
    op.create_index(
        "ix_runs_scope_created",
        "runs",
        ["workspace_id", "project_id", "created_at", "id"],
        unique=False,
    )
    op.create_table(
        "execution_events",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("parent_event_id", sa.Uuid(), nullable=True),
        sa.Column("type", sa.String(length=16), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=8), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("content_digest", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "run_id"],
            ["runs.workspace_id", "runs.project_id", "runs.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "run_id", "id"),
        sa.UniqueConstraint(
            "workspace_id",
            "project_id",
            "run_id",
            "sequence",
            name="uq_event_run_sequence",
        ),
    )
    op.create_index(
        "ix_events_run_parent",
        "execution_events",
        ["workspace_id", "project_id", "run_id", "parent_event_id"],
        unique=False,
    )

    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON agents, agent_versions, runs, "
        "execution_events, deleted_runs TO agentreplay_api"
    )


def downgrade() -> None:
    op.drop_index("ix_events_run_parent", table_name="execution_events")
    op.drop_table("execution_events")
    op.drop_index("ix_runs_scope_created", table_name="runs")
    op.drop_table("runs")
    op.drop_table("agent_versions")
    op.drop_index("ix_deleted_runs_expires", table_name="deleted_runs")
    op.drop_table("deleted_runs")
    op.drop_table("agents")
