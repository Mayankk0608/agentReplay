import base64
import hashlib
import hmac
import json
import os
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, NoReturn, cast
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener
from urllib.request import Request as UrlRequest

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from agentreplay_api.models import BrowserSession, RateLimit, User


def problem(status: int, code: str, message: str) -> NoReturn:
    headers = {"Retry-After": "60"} if status == 429 else None
    raise HTTPException(
        status, detail={"code": code, "message": message}, headers=headers
    )


def now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True)
class AuthConfig:
    origin: str
    issuer: str
    endpoint: str
    client: str
    secret: bytes
    secure: bool

    @classmethod
    def load(cls) -> "AuthConfig | None":
        issuer = os.getenv("OIDC_ISSUER")
        if not issuer:
            return None
        origin = os.getenv("AGENTREPLAY_ORIGIN", "http://127.0.0.1:3000")
        host = urlsplit(origin)
        secure = host.scheme == "https"
        if (
            (
                not secure
                and (
                    host.scheme != "http"
                    or host.hostname not in {"127.0.0.1", "localhost", "::1"}
                )
            )
            or not host.hostname
            or host.username is not None
            or host.path
            or host.query
            or host.fragment
        ):
            raise RuntimeError(
                "AGENTREPLAY_ORIGIN must be an HTTPS origin or a local preview origin"
            )
        secret = os.getenv("AGENTREPLAY_SECRET", "").encode()
        if len(secret) < 32:
            raise RuntimeError("AGENTREPLAY_SECRET must contain at least 32 bytes")
        endpoint = os.getenv("OIDC_INTERNAL_ISSUER", issuer)
        for address in (issuer, endpoint):
            parsed = urlsplit(address)
            if (
                parsed.scheme not in ({"https"} if secure else {"http", "https"})
                or not parsed.hostname
                or parsed.username is not None
                or parsed.query
                or parsed.fragment
            ):
                raise RuntimeError(
                    "OIDC issuer URLs must use the configured security scheme"
                )
        return cls(
            origin,
            issuer.rstrip("/"),
            endpoint.rstrip("/"),
            "agentreplay",
            secret,
            secure,
        )

    @property
    def session_cookie(self) -> str:
        return "__Host-ar_session" if self.secure else "ar_session"

    @property
    def login_cookie(self) -> str:
        return "__Host-ar_login" if self.secure else "ar_login"

    @property
    def callback(self) -> str:
        return f"{self.origin}/api/v1/auth/callback"

    def digest(self, purpose: str, value: str) -> str:
        return hmac.new(
            self.secret, f"{purpose}:{value}".encode(), "sha256"
        ).hexdigest()


class NoProviderRedirect(HTTPRedirectHandler):
    def redirect_request(
        self, req: UrlRequest, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


def provider_json(url: str, form: dict[str, str] | None = None) -> dict[str, Any]:
    opener = build_opener(NoProviderRedirect)
    request = UrlRequest(
        url, data=urlencode(form).encode() if form is not None else None
    )
    with opener.open(request, timeout=5) as response:
        payload = response.read(131073)
    if len(payload) > 131072:
        raise ValueError("Oversized identity response")
    value = json.loads(payload)
    if not isinstance(value, dict):
        raise ValueError("Invalid identity response")
    return value


def identity_claims(
    config: AuthConfig, code: str, verifier: str, nonce: str
) -> dict[str, Any]:
    provider = f"{config.endpoint}/protocol/openid-connect"
    try:
        token = provider_json(
            f"{provider}/token",
            {
                "client_id": config.client,
                "grant_type": "authorization_code",
                "redirect_uri": config.callback,
                "code": code,
                "code_verifier": verifier,
            },
        )["id_token"]
        header = jwt.get_unverified_header(token)
        key_id = header.get("kid")
        if not isinstance(key_id, str) or not key_id:
            raise ValueError("Missing signing key")
        keys = provider_json(f"{provider}/certs")["keys"]
        key = next(
            key for key in keys if key.get("kid") == key_id and key.get("use") == "sig"
        )
        claims = jwt.decode(
            token,
            key=jwt.PyJWK.from_dict(key, algorithm="RS256"),
            algorithms=["RS256"],
            audience=config.client,
            issuer=config.issuer,
            options={"require": ["exp", "iat", "sub", "nonce", "aud", "iss", "email"]},
        )
        if (
            claims["nonce"] != nonce
            or claims.get("azp", config.client) != config.client
        ):
            raise ValueError("Invalid authorized party or nonce")
        if claims.get("email_verified") is not True:
            problem(
                403,
                "email_unverified",
                "Verify your email with the identity provider before signing in.",
            )
        if (
            not isinstance(claims["sub"], str)
            or not 0 < len(claims["sub"]) <= 255
            or not isinstance(claims["email"], str)
            or not 0 < len(claims["email"]) <= 254
        ):
            raise ValueError("Invalid identity claims")
        return claims
    except (
        URLError,
        TimeoutError,
        ValueError,
        TypeError,
        KeyError,
        StopIteration,
        jwt.PyJWTError,
    ):
        problem(
            401,
            "identity_exchange_failed",
            "Sign-in could not be verified. Try signing in again.",
        )


def pkce(verifier: str) -> str:
    return (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )


def database(request: Request) -> Iterator[Session]:
    with Session(
        cast(Engine, request.app.state.engine), expire_on_commit=False
    ) as session:
        yield session


Db = Annotated[Session, Depends(database)]


def settings(request: Request) -> AuthConfig:
    return cast(AuthConfig, request.app.state.auth_config)


Config = Annotated[AuthConfig, Depends(settings)]


@dataclass(frozen=True)
class Actor:
    user: User
    session: BrowserSession


def current_actor(request: Request, db: Db, config: Config) -> Actor:
    token = request.cookies.get(config.session_cookie, "")
    if not 0 < len(token) <= 64:
        problem(401, "session_required", "Sign in to continue.")
    session = db.get(BrowserSession, config.digest("session", token))
    if session is None or session.expires_at <= now():
        problem(401, "session_expired", "Your session expired. Sign in again.")
    user = db.get(User, session.user_id)
    if user is None:
        problem(401, "session_expired", "Your session expired. Sign in again.")
    return Actor(user, session)


SignedIn = Annotated[Actor, Depends(current_actor)]


def check_origin(request: Request, config: Config) -> None:
    if request.headers.get("origin") != config.origin:
        problem(403, "origin_invalid", "The request origin could not be verified.")


def writable_actor(request: Request, config: Config, actor: SignedIn) -> Actor:
    check_origin(request, config)
    token = request.headers.get("x-csrf-token", "")
    if not token.isascii() or not hmac.compare_digest(actor.session.csrf, token):
        problem(403, "csrf_invalid", "Refresh the page and try again.")
    return actor


Editor = Annotated[Actor, Depends(writable_actor)]


def rate_limit(db: Session, scope: str, limit: int) -> None:
    # Use a short independent transaction so rejected requests also count.
    bucket = int(now().timestamp()) // 60
    with Session(db.get_bind()) as counter, counter.begin():
        change = insert(RateLimit).values(scope=scope, bucket=bucket, count=1)
        count = counter.scalar(
            change.on_conflict_do_update(
                index_elements=["scope", "bucket"], set_={"count": RateLimit.count + 1}
            ).returning(RateLimit.count)
        )
        if count == 1:
            counter.execute(
                delete(RateLimit).where(
                    RateLimit.scope == scope, RateLimit.bucket < bucket - 1
                )
            )
    if count is None or count > limit:
        problem(429, "rate_limited", "Too many requests. Try again in a minute.")


def expiring_in(seconds: int) -> datetime:
    return now() + timedelta(seconds=seconds)
