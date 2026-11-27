"""Provision the restricted API role and apply migrations before a Render deploy."""

import os
from typing import Any

from alembic import command
from alembic.config import Config
from alembic.util import CommandError
from psycopg import Connection, Error, connect, sql
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError

API_ROLE = "agentreplay_api"
MIGRATOR_ROLE = "agentreplay_migrator"


def prepare_api_role(
    owner: Connection[tuple[Any, ...]], database: str, password: str
) -> None:
    role = owner.execute(
        """
        SELECT rolcanlogin
            AND NOT (rolsuper OR rolcreaterole OR rolcreatedb
                     OR rolreplication OR rolbypassrls)
            AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)
        FROM pg_roles WHERE rolname = %s
        """,
        (API_ROLE,),
    ).fetchone()
    if role is None:
        verifier = owner.pgconn.encrypt_password(
            password.encode(), API_ROLE.encode(), b"scram-sha-256"
        ).decode()
        owner.execute(
            sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                sql.Identifier(API_ROLE), sql.Literal(verifier)
            )
        )
    elif not role[0]:
        raise ValueError(
            "The API role has unexpected privileges in the staging database."
        )

    database_name = sql.Identifier(database)
    api_role = sql.Identifier(API_ROLE)
    owner.execute(
        sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(database_name)
    )
    owner.execute(
        sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(database_name, api_role)
    )
    owner.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
    owner.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(api_role))
    can_create = owner.execute(
        "SELECT has_schema_privilege(%s, 'public', 'CREATE')", (API_ROLE,)
    ).fetchone()
    if can_create is None or can_create[0]:
        raise ValueError(
            "The API role can create schema objects in the staging database."
        )


def main() -> None:
    owner_url = make_url(os.environ["RENDER_MIGRATION_DATABASE_URL"])
    database = owner_url.database
    if (
        owner_url.drivername != "postgresql"
        or owner_url.username != MIGRATOR_ROLE
        or not database
        or database != os.environ["PGDATABASE"]
    ):
        raise ValueError(
            "The migration connection must use the staging database owner."
        )
    password = os.environ["PGPASSWORD"]
    if not password:
        raise ValueError("The staging API role password is empty.")

    with connect(
        owner_url.render_as_string(hide_password=False),
        autocommit=True,
        connect_timeout=5,
    ) as owner:
        owner.execute("SET statement_timeout = '60s'")
        owner.execute("SELECT pg_advisory_lock(1952557095, 1)")
        with owner.transaction():
            prepare_api_role(owner, database, password)

        runtime_url = owner_url.set(username=API_ROLE, password=password)
        with connect(
            runtime_url.render_as_string(hide_password=False), connect_timeout=5
        ) as api:
            api.execute("SELECT 1")

        os.environ["DATABASE_URL"] = owner_url.set(
            drivername="postgresql+psycopg"
        ).render_as_string(hide_password=False)
        command.upgrade(Config("alembic.ini"), "head")
    print("Render database migration complete.")


if __name__ == "__main__":
    try:
        main()
    except Error as error:
        raise SystemExit(
            f"Render database provisioning failed (SQLSTATE {error.sqlstate or 'unavailable'})."
        ) from None
    except (CommandError, SQLAlchemyError):
        raise SystemExit("The Render database migration failed.") from None
