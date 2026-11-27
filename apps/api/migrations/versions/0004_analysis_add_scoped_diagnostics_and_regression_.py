"""Add scoped diagnostics and regression approvals."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_analysis"
down_revision = "0003_recordings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "diagnostic_results",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("analyzer", sa.String(length=32), nullable=False),
        sa.Column("event_count", sa.Integer(), nullable=False),
        sa.Column("findings", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "completed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "run_id"],
            ["runs.workspace_id", "runs.project_id", "runs.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "run_id", "analyzer"),
    )
    op.create_table(
        "regression_suites",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("fixture_digest", sa.String(length=64), nullable=False),
        sa.Column("approved_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "run_id"],
            ["runs.workspace_id", "runs.project_id", "runs.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "id"),
        sa.UniqueConstraint(
            "workspace_id", "project_id", "run_id", "name", name="uq_suite_run_name"
        ),
    )
    op.create_table(
        "regression_tests",
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("suite_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column(
            "assertions", postgresql.JSONB(astext_type=sa.Text()), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "project_id", "suite_id"],
            [
                "regression_suites.workspace_id",
                "regression_suites.project_id",
                "regression_suites.id",
            ],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("workspace_id", "project_id", "suite_id", "id"),
    )

    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON diagnostic_results, regression_suites, "
        "regression_tests TO agentreplay_api"
    )


def downgrade() -> None:
    op.drop_table("regression_tests")
    op.drop_table("regression_suites")
    op.drop_table("diagnostic_results")
