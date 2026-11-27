import json
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager
from typing import Any, Literal
from uuid import uuid4

from fastapi import FastAPI, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from agentreplay_api import analysis, auth, projects, replay, traces
from agentreplay_api.database import create_database_engine
from agentreplay_api.security import AuthConfig

SCHEMA_HEAD = "0004_analysis"
REQUEST_BYTES = 576 * 1024


def error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    return JSONResponse(
        {"code": code, "message": message, "request_id": request.state.request_id},
        status_code=status_code,
        headers=headers,
    )


class RequestBoundary:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith("/api/v1/"):
            await self.app(scope, receive, send)
            return
        request = Request(scope)
        request.state.request_id = uuid4().hex

        async def send_private(message: Message) -> None:
            if message["type"] == "http.response.start":
                message.setdefault("headers", []).extend(
                    [
                        (b"cache-control", b"private, no-store"),
                        (b"referrer-policy", b"no-referrer"),
                    ]
                )
            await send(message)

        chunks = bytearray()
        limit = 512 * 1024 if scope["path"].endswith("/events:batch") else REQUEST_BYTES
        if request.method in {"POST", "PATCH", "PUT", "DELETE"}:
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunks.extend(message.get("body", b""))
                if len(chunks) > limit:
                    failure = error_response(
                        request, 413, "body_too_large", "The request body is too large."
                    )
                    await failure(scope, receive, send_private)
                    return
                if not message.get("more_body"):
                    break
            if (
                chunks
                and request.headers.get("content-type", "").split(";", 1)[0].strip()
                != "application/json"
            ):
                failure = error_response(
                    request,
                    415,
                    "content_type_invalid",
                    "Send an application/json body.",
                )
                await failure(scope, receive, send_private)
                return
            if chunks:
                try:
                    json.loads(chunks)
                except (ValueError, RecursionError):
                    failure = error_response(
                        request, 422, "invalid_json", "Send a valid, bounded JSON body."
                    )
                    await failure(scope, receive, send_private)
                    return

        delivered = False

        async def buffered_body() -> Message:
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {"type": "http.request", "body": bytes(chunks), "more_body": False}

        await self.app(
            scope,
            buffered_body
            if request.method in {"POST", "PATCH", "PUT", "DELETE"}
            else receive,
            send_private,
        )


class HealthStatus(BaseModel):
    status: Literal["ok", "unavailable"]


def create_app() -> FastAPI:
    engine = create_database_engine()
    config = AuthConfig.load()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="AgentReplay API", version="0.1.0", lifespan=lifespan)
    app.state.engine = engine
    if config:
        app.state.auth_config = config
        app.add_middleware(RequestBoundary)
        app.include_router(auth.router, prefix="/api/v1")
        app.include_router(auth.account, prefix="/api/v1")
        app.include_router(projects.router, prefix="/api/v1")
        app.include_router(traces.router, prefix="/api/v1")
        app.include_router(replay.router, prefix="/api/v1")
        app.include_router(analysis.router, prefix="/api/v1")

        @app.exception_handler(HTTPException)
        async def http_error(request: Request, error: HTTPException) -> JSONResponse:
            if not request.url.path.startswith("/api/v1/"):
                return JSONResponse(
                    {"detail": error.detail},
                    status_code=error.status_code,
                    headers=error.headers,
                )
            detail: dict[str, Any] = (
                error.detail if isinstance(error.detail, dict) else {}
            )
            return error_response(
                request,
                error.status_code,
                detail.get("code", "request_failed"),
                detail.get("message", "The request could not be completed."),
                error.headers,
            )

        @app.exception_handler(RequestValidationError)
        async def invalid_request(
            request: Request, error: RequestValidationError
        ) -> JSONResponse:
            return error_response(
                request,
                422,
                "validation_failed",
                "Check the request fields and try again.",
            )

        @app.exception_handler(SQLAlchemyError)
        async def database_unavailable(
            request: Request, error: SQLAlchemyError
        ) -> JSONResponse:
            return error_response(
                request,
                503,
                "database_unavailable",
                "The service is temporarily unavailable.",
            )

    @app.get("/health/live", operation_id="getLiveness", tags=["health"])
    def liveness(response: Response) -> HealthStatus:
        response.headers["Cache-Control"] = "no-store"
        return HealthStatus(status="ok")

    @app.get(
        "/health/ready",
        operation_id="getReadiness",
        responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": HealthStatus}},
        tags=["health"],
    )
    def readiness(response: Response) -> HealthStatus:
        response.headers["Cache-Control"] = "no-store"

        try:
            with engine.connect() as connection:
                connection.execute(text("SET LOCAL statement_timeout = '1500ms'"))
                if config:
                    revision = connection.scalar(
                        text("SELECT version_num FROM public.alembic_version")
                    )
                    if revision != SCHEMA_HEAD:
                        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
                        return HealthStatus(status="unavailable")
                else:
                    connection.execute(text("SELECT 1"))
        except SQLAlchemyError:
            response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
            return HealthStatus(status="unavailable")

        return HealthStatus(status="ok")

    return app
