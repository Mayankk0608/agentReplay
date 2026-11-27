from secrets import token_urlsafe
from typing import Annotated, Literal
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import delete, select, text
from sqlalchemy.dialects.postgresql import insert

from agentreplay_api.models import (
    AuthAttempt,
    BrowserSession,
    DeletedIdentity,
    Membership,
    User,
)
from agentreplay_api.security import (
    Config,
    Db,
    Editor,
    SignedIn,
    expiring_in,
    identity_claims,
    now,
    pkce,
    problem,
    rate_limit,
)

router = APIRouter(prefix="/auth", tags=["identity"])
account = APIRouter(tags=["identity"])

Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]


class ProfileChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class Profile(BaseModel):
    id: str
    email: str
    name: str
    csrfToken: str


def profile(user: User, session: BrowserSession) -> Profile:
    return Profile(
        id=str(user.id), email=user.email, name=user.name, csrfToken=session.csrf
    )


@router.get(
    "/start", operation_id="startAuthentication", response_class=RedirectResponse
)
def start(
    request: Request,
    db: Db,
    config: Config,
    intent: Literal["login", "register", "recover"] = "login",
) -> RedirectResponse:
    rate_limit(db, "oidc:start", 90)
    state, nonce, verifier = (token_urlsafe(32) for _ in range(3))
    browser = request.cookies.get(config.login_cookie, "")
    if not 0 < len(browser) <= 64:
        browser = token_urlsafe(32)
    db.execute(delete(AuthAttempt).where(AuthAttempt.expires_at <= now()))
    db.add(
        AuthAttempt(
            digest=config.digest("oidc-state", state),
            browser_digest=config.digest("oidc-browser", browser),
            nonce=nonce,
            verifier=verifier,
            expires_at=expiring_in(600),
        )
    )
    db.commit()
    route = "registrations" if intent == "register" else "auth"
    query = urlencode(
        {
            "response_type": "code",
            "scope": "openid email profile",
            "client_id": config.client,
            "redirect_uri": config.callback,
            "state": state,
            "nonce": nonce,
            "code_challenge": pkce(verifier),
            "code_challenge_method": "S256",
            **({"prompt": "login"} if intent == "recover" else {}),
        }
    )
    response = RedirectResponse(
        f"{config.issuer}/protocol/openid-connect/{route}?{query}", 303
    )
    response.set_cookie(
        config.login_cookie,
        browser,
        max_age=600,
        httponly=True,
        secure=config.secure,
        samesite="lax",
    )
    return response


@router.get(
    "/callback", operation_id="completeAuthentication", response_class=RedirectResponse
)
def callback(
    request: Request,
    db: Db,
    config: Config,
    state: Annotated[str, Query(max_length=64)] = "",
    code: Annotated[str, Query(max_length=2048)] = "",
) -> RedirectResponse:
    rate_limit(db, "oidc:callback", 90)
    browser = request.cookies.get(config.login_cookie, "")
    if not state or not 0 < len(browser) <= 64:
        return RedirectResponse("/login?error=expired", 303)
    attempt = db.execute(
        delete(AuthAttempt)
        .where(
            AuthAttempt.digest == config.digest("oidc-state", state),
            AuthAttempt.browser_digest == config.digest("oidc-browser", browser),
            AuthAttempt.expires_at > now(),
        )
        .returning(AuthAttempt.verifier, AuthAttempt.nonce)
    ).one_or_none()
    db.commit()
    if not attempt or not code:
        return RedirectResponse("/login?error=expired", 303)
    try:
        claims = identity_claims(config, code, attempt.verifier, attempt.nonce)
    except HTTPException as error:
        reason = "verify" if error.status_code == 403 else "provider"
        return RedirectResponse(f"/login?error={reason}", 303)
    subject = claims["sub"]
    identity = config.digest("deleted-identity", f"{config.issuer}\0{subject}")
    lock_identity(db, identity)
    if db.get(DeletedIdentity, identity):
        return RedirectResponse("/login?error=deleted", 303)
    name = claims.get("name")
    if not isinstance(name, str) or not name.strip():
        name = claims["email"].split("@", 1)[0]
    create_user = insert(User).values(
        issuer=config.issuer, subject=subject, email=claims["email"], name=name[:120]
    )
    user_id = db.scalar(
        create_user.on_conflict_do_update(
            constraint="uq_user_identity", set_={"email": create_user.excluded.email}
        ).returning(User.id)
    )
    if user_id is None:
        problem(503, "identity_unavailable", "Sign-in is temporarily unavailable.")
    old = request.cookies.get(config.session_cookie)
    if old and len(old) <= 64:
        db.execute(
            delete(BrowserSession).where(
                BrowserSession.digest == config.digest("session", old)
            )
        )
    db.execute(delete(BrowserSession).where(BrowserSession.expires_at <= now()))
    token = token_urlsafe(32)
    db.add(
        BrowserSession(
            digest=config.digest("session", token),
            user_id=user_id,
            csrf=token_urlsafe(32),
            expires_at=expiring_in(28800),
        )
    )
    db.commit()

    response = RedirectResponse("/app/projects", 303)
    response.set_cookie(
        config.session_cookie,
        token,
        max_age=28800,
        httponly=True,
        secure=config.secure,
        samesite="lax",
    )
    response.delete_cookie(
        config.login_cookie, httponly=True, secure=config.secure, samesite="lax"
    )
    return response


def lock_identity(db: Db, digest: str) -> None:
    value = int.from_bytes(bytes.fromhex(digest[:16]), "big", signed=True)
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": value})


@account.get("/me", operation_id="getProfile")
def me(actor: SignedIn) -> Profile:
    return profile(actor.user, actor.session)


@account.patch("/me", operation_id="updateProfile")
def update(change: ProfileChange, db: Db, actor: Editor) -> Profile:
    actor.user.name = change.name
    db.commit()
    return profile(actor.user, actor.session)


class SignedOut(BaseModel):
    providerLogout: str


def provider_logout(config: Config) -> SignedOut:
    query = urlencode(
        {
            "client_id": config.client,
            "post_logout_redirect_uri": f"{config.origin}/login",
        }
    )
    return SignedOut(
        providerLogout=f"{config.issuer}/protocol/openid-connect/logout?{query}"
    )


def clear_session(response: Response, config: Config) -> None:
    response.delete_cookie(
        config.session_cookie, httponly=True, secure=config.secure, samesite="lax"
    )


@router.post("/logout", operation_id="logout")
def logout(response: Response, db: Db, actor: Editor, config: Config) -> SignedOut:
    db.delete(actor.session)
    db.commit()
    clear_session(response, config)
    return provider_logout(config)


@account.delete("/me", operation_id="deleteAccount")
def delete_account(
    response: Response, db: Db, actor: Editor, config: Config
) -> SignedOut:
    rate_limit(db, f"delete-account:{actor.user.id}", 5)
    identity = config.digest(
        "deleted-identity", f"{actor.user.issuer}\0{actor.user.subject}"
    )
    lock_identity(db, identity)
    db.execute(select(User.id).where(User.id == actor.user.id).with_for_update())
    owned = db.scalar(
        select(Membership.workspace_id)
        .where(Membership.user_id == actor.user.id, Membership.role == "owner")
        .limit(1)
    )
    if owned:
        problem(
            409,
            "workspace_owner",
            "Transfer ownership or delete the workspace before deleting your account.",
        )
    db.add(DeletedIdentity(digest=identity))
    db.delete(actor.user)
    db.commit()
    clear_session(response, config)
    return provider_logout(config)
