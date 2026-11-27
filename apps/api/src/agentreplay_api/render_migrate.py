"""Prepare scoped database roles and migrate the Render staging database."""

import os
from typing import Any

from alembic import command
from alembic.config import Config
from alembic.util import CommandError
from psycopg import Connection, Error, connect, sql
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError

API_ROLE = "agentreplay_api"
IDENTITY_ROLE = "agentreplay_identity"
MIGRATOR_ROLE = "agentreplay_migrator"


def ensure_login(
    owner: Connection[tuple[Any, ...]], role_name: str, password: str
) -> None:
    role = owner.execute(
        """
        SELECT rolcanlogin
            AND NOT (rolsuper OR rolcreaterole OR rolcreatedb
                     OR rolreplication OR rolbypassrls)
            AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)
        FROM pg_roles WHERE rolname = %s
        """,
        (role_name,),
    ).fetchone()
    if role is None:
        verifier = owner.pgconn.encrypt_password(
            password.encode(), role_name.encode(), b"scram-sha-256"
        ).decode()
        owner.execute(
            sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                sql.Identifier(role_name), sql.Literal(verifier)
            )
        )
    elif not role[0]:
        raise ValueError("A staging service role has unexpected database privileges.")


def prepare_roles(
    owner: Connection[tuple[Any, ...]],
    database: str,
    api_password: str,
    identity_password: str,
) -> None:
    ensure_login(owner, API_ROLE, api_password)
    ensure_login(owner, IDENTITY_ROLE, identity_password)
    database_name = sql.Identifier(database)
    api_role = sql.Identifier(API_ROLE)
    identity_role = sql.Identifier(IDENTITY_ROLE)
    owner.execute(
        sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(database_name)
    )
    owner.execute(
        sql.SQL("GRANT CONNECT ON DATABASE {} TO {}, {}").format(
            database_name, api_role, identity_role
        )
    )
    owner.execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
    owner.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(api_role))
    owner.execute("CREATE SCHEMA IF NOT EXISTS keycloak")
    owner.execute("REVOKE ALL ON SCHEMA keycloak FROM PUBLIC")
    owner.execute(
        sql.SQL("GRANT USAGE, CREATE ON SCHEMA keycloak TO {}").format(identity_role)
    )
    privileges = owner.execute(
        """
        SELECT has_schema_privilege(%s, 'public', 'CREATE'),
               has_schema_privilege(%s, 'keycloak', 'USAGE'),
               has_schema_privilege(%s, 'public', 'USAGE'),
               has_schema_privilege(%s, 'keycloak', 'CREATE')
        """,
        (API_ROLE, API_ROLE, IDENTITY_ROLE, IDENTITY_ROLE),
    ).fetchone()
    if privileges != (False, False, False, True):
        raise ValueError(
            "The staging database roles lack the expected schema isolation."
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
    api_password = os.environ["PGPASSWORD"]
    identity_password = os.environ["RENDER_IDENTITY_DATABASE_PASSWORD"]
    if not api_password or not identity_password:
        raise ValueError("The staging database role password is empty.")

    with connect(
        owner_url.render_as_string(hide_password=False),
        autocommit=True,
        connect_timeout=5,
    ) as owner:
        owner.execute("SET statement_timeout = '60s'")
        owner.execute("SELECT pg_advisory_lock(1952557095, 1)")
        with owner.transaction():
            prepare_roles(owner, database, api_password, identity_password)

        for role_name, password in (
            (API_ROLE, api_password),
            (IDENTITY_ROLE, identity_password),
        ):
            login = owner_url.set(username=role_name, password=password)
            with connect(
                login.render_as_string(hide_password=False), connect_timeout=5
            ):
                pass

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
