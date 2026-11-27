import hmac
import re
from datetime import datetime
from secrets import token_urlsafe
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Header, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from agentreplay_api.models import (
    AuditEvent,
    IngestionKey,
    Membership,
    Project,
    User,
    Workspace,
)
from agentreplay_api.security import (
    Config,
    Db,
    Editor,
    SignedIn,
    expiring_in,
    now,
    problem,
    rate_limit,
)

router = APIRouter(tags=["projects"])
MANAGERS = {"owner", "admin"}
EXPORTERS = {"owner", "admin", "member"}
Role = Literal["admin", "member", "viewer"]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
]
Slug = Annotated[
    str,
    StringConstraints(min_length=1, max_length=64, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$"),
]
Category = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)
]
Bearer = Annotated[str, Header(alias="Authorization", max_length=160)]
KEY_PATTERN = re.compile(r"Bearer ar_([0-9a-f]{32})_([A-Za-z0-9_-]{43})")


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid")


class WorkspaceInput(Payload):
    name: Name


class WorkspaceInfo(WorkspaceInput):
    id: UUID
    role: str


class MembershipInput(Payload):
    user_id: UUID
    role: Role


class MembershipInfo(BaseModel):
    user_id: UUID
    name: str
    role: str


class ProjectInput(Payload):
    name: Name
    slug: Slug
    framework: Category = "Python"
    environment: Category = "development"


class ProjectInfo(ProjectInput):
    id: UUID
    workspace_id: UUID


class KeyInput(Payload):
    label: Name
    expires_in_days: Annotated[int, Field(ge=1, le=365)] = 90


class KeyInfo(BaseModel):
    id: UUID
    label: str
    masked: str
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    checked_at: datetime | None


class IssuedKey(KeyInfo):
    token: str


class OwnershipTransfer(Payload):
    user_id: UUID


def audit(
    db: Session,
    action: str,
    workspace_id: UUID,
    actor_id: UUID | None,
    resource_id: UUID,
) -> None:
    db.add(
        AuditEvent(
            workspace_id=workspace_id,
            actor_id=actor_id,
            resource_id=resource_id,
            action=action,
        )
    )


def workspace_access(
    db: Session, workspace_id: UUID, user_id: UUID, *, lock: bool = False
) -> tuple[Workspace, Membership]:
    query = (
        select(Workspace, Membership)
        .join(Membership, Membership.workspace_id == Workspace.id)
        .where(Workspace.id == workspace_id, Membership.user_id == user_id)
    )
    if lock:
        # Serialize permission changes, project mutation, and key management per workspace.
        db.execute(
            select(Workspace.id).where(Workspace.id == workspace_id).with_for_update()
        )
    result = db.execute(query).one_or_none()
    if result is None:
        problem(404, "workspace_not_found", "Workspace not found.")
    workspace, membership = result
    return workspace, membership


def project_access(
    db: Session,
    project_id: UUID,
    user_id: UUID,
    roles: set[str] | None = None,
    *,
    lock: bool = False,
) -> tuple[Project, Membership]:
    project = db.scalar(
        select(Project)
        .join(Membership, Membership.workspace_id == Project.workspace_id)
        .where(Project.id == project_id, Membership.user_id == user_id)
    )
    if project is None:
        problem(404, "project_not_found", "Project not found.")
    _, member = workspace_access(db, project.workspace_id, user_id, lock=lock)
    if lock:
        # A transaction may have deleted the project before this transaction acquired the lock.
        current = db.scalar(
            select(Project).where(
                Project.id == project_id, Project.workspace_id == member.workspace_id
            )
        )
        if current is None:
            problem(404, "project_not_found", "Project not found.")
        project = current
    if roles is not None:
        require_role(member, roles)
    return project, member


def require_role(member: Membership, roles: set[str]) -> None:
    if member.role not in roles:
        problem(403, "role_required", "Your workspace role cannot perform this action.")


def project_info(project: Project) -> ProjectInfo:
    return ProjectInfo.model_validate(project, from_attributes=True)


def commit_project(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as error:
        original = getattr(error.orig, "diag", None)
        if getattr(original, "constraint_name", None) != "uq_project_slug":
            raise
        problem(
            409,
            "project_slug_exists",
            "Choose a different project slug in this workspace.",
        )


@router.get("/workspaces", operation_id="listWorkspaces")
def workspaces(db: Db, actor: SignedIn) -> list[WorkspaceInfo]:
    rows = db.execute(
        select(Workspace, Membership)
        .join(Membership, Membership.workspace_id == Workspace.id)
        .where(Membership.user_id == actor.user.id)
        .order_by(Workspace.name, Workspace.id)
    )
    return [WorkspaceInfo(id=w.id, name=w.name, role=m.role) for w, m in rows]


@router.post("/workspaces", status_code=201, operation_id="createWorkspace")
def create_workspace(payload: WorkspaceInput, db: Db, actor: Editor) -> WorkspaceInfo:
    if (
        db.scalar(
            select(User.id).where(User.id == actor.user.id).with_for_update(read=True)
        )
        is None
    ):
        problem(401, "session_expired", "Your session expired. Sign in again.")
    workspace = Workspace(name=payload.name)
    db.add(workspace)
    db.flush()
    db.add(Membership(workspace_id=workspace.id, user_id=actor.user.id, role="owner"))
    audit(db, "workspace.created", workspace.id, actor.user.id, workspace.id)
    db.commit()
    return WorkspaceInfo(id=workspace.id, name=workspace.name, role="owner")


@router.delete(
    "/workspaces/{workspace_id}", status_code=204, operation_id="deleteWorkspace"
)
def delete_workspace(workspace_id: UUID, db: Db, actor: Editor) -> Response:
    workspace, member = workspace_access(db, workspace_id, actor.user.id, lock=True)
    require_role(member, {"owner"})
    audit(db, "workspace.deleted", workspace.id, actor.user.id, workspace.id)
    db.delete(workspace)
    db.commit()
    return Response(status_code=204)


@router.get("/workspaces/{workspace_id}/members", operation_id="listMembers")
def members(workspace_id: UUID, db: Db, actor: SignedIn) -> list[MembershipInfo]:
    _, member = workspace_access(db, workspace_id, actor.user.id)
    require_role(member, MANAGERS)
    rows = db.execute(
        select(Membership, User.name)
        .join(User, Membership.user_id == User.id)
        .where(Membership.workspace_id == workspace_id)
        .order_by(User.name, User.id)
    )
    return [
        MembershipInfo(user_id=m.user_id, name=name, role=m.role) for m, name in rows
    ]


@router.post("/workspaces/{workspace_id}/members", operation_id="setMembership")
def set_membership(
    workspace_id: UUID, payload: MembershipInput, db: Db, actor: Editor
) -> MembershipInfo:
    _, member = workspace_access(db, workspace_id, actor.user.id, lock=True)
    require_role(member, {"owner"})
    rate_limit(db, f"member:{actor.user.id}", 30)
    user = db.get(User, payload.user_id)
    if user is None:
        problem(
            404,
            "user_not_found",
            "Account not found. Ask for the account ID from the user’s profile.",
        )
    target = db.get(Membership, (workspace_id, payload.user_id))
    if target is None:
        target = Membership(
            workspace_id=workspace_id, user_id=payload.user_id, role=payload.role
        )
        db.add(target)
    elif target.role == "owner":
        problem(409, "owner_protected", "Use ownership transfer to change the owner.")
    else:
        target.role = payload.role
    audit(db, "membership.changed", workspace_id, actor.user.id, payload.user_id)
    db.commit()
    return MembershipInfo(user_id=user.id, name=user.name, role=target.role)


@router.delete(
    "/workspaces/{workspace_id}/members/{user_id}",
    status_code=204,
    operation_id="removeMember",
)
def remove_member(workspace_id: UUID, user_id: UUID, db: Db, actor: Editor) -> Response:
    _, member = workspace_access(db, workspace_id, actor.user.id, lock=True)
    require_role(member, {"owner"})
    target = db.get(Membership, (workspace_id, user_id))
    if target is None:
        problem(404, "member_not_found", "Member not found.")
    if target.role == "owner":
        problem(409, "owner_protected", "Transfer ownership before removing the owner.")
    audit(db, "membership.removed", workspace_id, actor.user.id, user_id)
    db.delete(target)
    db.commit()
    return Response(status_code=204)


@router.post(
    "/workspaces/{workspace_id}/transfer",
    status_code=204,
    operation_id="transferWorkspace",
)
def transfer(
    workspace_id: UUID, payload: OwnershipTransfer, db: Db, actor: Editor
) -> Response:
    _, member = workspace_access(db, workspace_id, actor.user.id, lock=True)
    require_role(member, {"owner"})
    user = db.scalar(
        select(User.id).where(User.id == payload.user_id).with_for_update(read=True)
    )
    target = db.get(Membership, (workspace_id, payload.user_id))
    if user is None or target is None or target.user_id == member.user_id:
        problem(409, "transfer_invalid", "Choose another active workspace member.")
    member.role = "admin"
    db.flush()
    target.role = "owner"
    audit(
        db,
        "workspace.ownership_transferred",
        workspace_id,
        actor.user.id,
        target.user_id,
    )
    db.commit()
    return Response(status_code=204)


@router.get("/workspaces/{workspace_id}/projects", operation_id="listProjects")
def projects(workspace_id: UUID, db: Db, actor: SignedIn) -> list[ProjectInfo]:
    workspace_access(db, workspace_id, actor.user.id)
    return [
        project_info(p)
        for p in db.scalars(
            select(Project)
            .where(Project.workspace_id == workspace_id)
            .order_by(Project.name, Project.id)
        )
    ]


@router.post(
    "/workspaces/{workspace_id}/projects", status_code=201, operation_id="createProject"
)
def create_project(
    workspace_id: UUID, payload: ProjectInput, db: Db, actor: Editor
) -> ProjectInfo:
    _, member = workspace_access(db, workspace_id, actor.user.id, lock=True)
    require_role(member, MANAGERS)
    project = Project(id=uuid4(), workspace_id=workspace_id, **payload.model_dump())
    db.add(project)
    audit(db, "project.created", workspace_id, actor.user.id, project.id)
    commit_project(db)
    return project_info(project)


@router.get("/projects/{project_id}", operation_id="getProject")
def get_project(project_id: UUID, db: Db, actor: SignedIn) -> ProjectInfo:
    project, _ = project_access(db, project_id, actor.user.id)
    return project_info(project)


@router.patch("/projects/{project_id}", operation_id="updateProject")
def update_project(
    project_id: UUID, payload: ProjectInput, db: Db, actor: Editor
) -> ProjectInfo:
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    project.name, project.slug = payload.name, payload.slug
    project.framework, project.environment = payload.framework, payload.environment
    audit(db, "project.updated", project.workspace_id, actor.user.id, project.id)
    commit_project(db)
    return project_info(project)


@router.delete("/projects/{project_id}", status_code=204, operation_id="deleteProject")
def delete_project(project_id: UUID, db: Db, actor: Editor) -> Response:
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    audit(db, "project.deleted", project.workspace_id, actor.user.id, project.id)
    db.delete(project)
    db.commit()
    return Response(status_code=204)


def key_info(key: IngestionKey) -> KeyInfo:
    return KeyInfo(
        id=key.id,
        label=key.label,
        masked=f"ar_{key.id.hex[:8]}…",
        created_at=key.created_at,
        expires_at=key.expires_at,
        revoked_at=key.revoked_at,
        checked_at=key.checked_at,
    )


def create_key(
    db: Session, config: Config, project: Project, payload: KeyInput
) -> tuple[IngestionKey, str]:
    key_id = uuid4()
    token = f"ar_{key_id.hex}_{token_urlsafe(32)}"
    key = IngestionKey(
        id=key_id,
        workspace_id=project.workspace_id,
        project_id=project.id,
        label=payload.label,
        digest=config.digest("key-v1", token),
        expires_at=expiring_in(payload.expires_in_days * 86400),
    )
    db.add(key)
    return key, token


def scoped_key(db: Session, project: Project, key_id: UUID) -> IngestionKey:
    key = db.scalar(
        select(IngestionKey)
        .where(
            IngestionKey.id == key_id,
            IngestionKey.project_id == project.id,
            IngestionKey.workspace_id == project.workspace_id,
        )
        .with_for_update()
    )
    if key is None:
        problem(404, "key_not_found", "API key not found.")
    return key


@router.get("/projects/{project_id}/keys", operation_id="listProjectKeys")
def keys(project_id: UUID, db: Db, actor: SignedIn) -> list[KeyInfo]:
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS)
    rows = db.scalars(
        select(IngestionKey)
        .where(
            IngestionKey.project_id == project.id,
            IngestionKey.workspace_id == project.workspace_id,
        )
        .order_by(IngestionKey.created_at.desc(), IngestionKey.id)
    )
    return [key_info(key) for key in rows]


@router.post(
    "/projects/{project_id}/keys", status_code=201, operation_id="issueProjectKey"
)
def issue_key(
    project_id: UUID, payload: KeyInput, db: Db, actor: Editor, config: Config
) -> IssuedKey:
    rate_limit(db, f"keys:{actor.user.id}", 30)
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    key, token = create_key(db, config, project, payload)
    audit(db, "key.issued", project.workspace_id, actor.user.id, key.id)
    db.commit()
    return IssuedKey(**key_info(key).model_dump(), token=token)


@router.post(
    "/projects/{project_id}/keys/{key_id}/rotate",
    status_code=201,
    operation_id="rotateProjectKey",
)
def rotate_key(
    project_id: UUID,
    key_id: UUID,
    payload: KeyInput,
    db: Db,
    actor: Editor,
    config: Config,
) -> IssuedKey:
    rate_limit(db, f"keys:{actor.user.id}", 30)
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    previous = scoped_key(db, project, key_id)
    if previous.revoked_at:
        problem(409, "key_revoked", "This key has been revoked.")
    previous.revoked_at = now()
    key, token = create_key(db, config, project, payload)
    audit(db, "key.revoked", project.workspace_id, actor.user.id, previous.id)
    audit(db, "key.rotated", project.workspace_id, actor.user.id, key.id)
    db.commit()
    return IssuedKey(**key_info(key).model_dump(), token=token)


@router.delete(
    "/projects/{project_id}/keys/{key_id}",
    status_code=204,
    operation_id="revokeProjectKey",
)
def revoke_key(project_id: UUID, key_id: UUID, db: Db, actor: Editor) -> Response:
    rate_limit(db, f"keys:{actor.user.id}", 30)
    project, _ = project_access(db, project_id, actor.user.id, MANAGERS, lock=True)
    key = scoped_key(db, project, key_id)
    if not key.revoked_at:
        key.revoked_at = now()
        audit(db, "key.revoked", project.workspace_id, actor.user.id, key.id)
    db.commit()
    return Response(status_code=204)


def authorize_key(
    db: Session,
    config: Config,
    project_id: UUID,
    authorization: str,
    *,
    write: bool = False,
) -> IngestionKey:
    match = KEY_PATTERN.fullmatch(authorization)
    if match is None:
        problem(401, "key_invalid", "Provide a valid project ingestion key.")
    key_id = UUID(hex=match[1])
    # Read without a lock until credentials are verified. Recheck inside the write transaction.
    query = select(IngestionKey).where(
        IngestionKey.id == key_id, IngestionKey.project_id == project_id
    )
    key = db.scalar(query)
    supplied = config.digest("key-v1", authorization[7:])
    if key is None or not hmac.compare_digest(key.digest, supplied):
        problem(401, "key_invalid", "Provide a valid project ingestion key.")
    key = db.scalar(
        query.with_for_update(read=not write).execution_options(populate_existing=True)
    )
    if (
        key is None
        or key.digest_version != 1
        or key.revoked_at
        or key.expires_at <= now()
    ):
        problem(401, "key_invalid", "Provide a valid project ingestion key.")
    return key


@router.post("/projects/{project_id}/ingestion:check", operation_id="checkIngestionKey")
def check_key(
    project_id: UUID, db: Db, config: Config, authorization: Bearer = ""
) -> dict[str, str]:
    key = authorize_key(db, config, project_id, authorization, write=True)
    rate_limit(db, f"check:{key.id}", 60)
    key.checked_at = now()
    db.commit()
    return {"status": "authenticated", "scope": "trace:write"}
