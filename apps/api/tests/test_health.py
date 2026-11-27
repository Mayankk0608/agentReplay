from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from agentreplay_api.main import create_app

UNREACHABLE_DATABASE = (
    "postgresql+psycopg://example:private-test-value@127.0.0.1:1/agentreplay"
)


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("DATABASE_URL", UNREACHABLE_DATABASE)
    with TestClient(create_app()) as test_client:
        yield test_client


def test_liveness_does_not_depend_on_postgres(client: TestClient) -> None:
    response = client.get("/health/live")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"


def test_unavailable_database_returns_only_safe_status(client: TestClient) -> None:
    response = client.get("/health/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}
    assert response.headers["cache-control"] == "no-store"


def test_readiness_schema_documents_unavailable_response(client: TestClient) -> None:
    schema = client.get("/openapi.json").json()
    operation = schema["paths"]["/health/ready"]["get"]
    assert operation["operationId"] == "getReadiness"
    assert set(operation["responses"]) == {"200", "503"}


def test_missing_database_url_fails_at_startup(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL is required"):
        create_app()


@pytest.mark.parametrize(
    ("database_url", "message"),
    [
        ("invalid-private-test-value", "must be a valid PostgreSQL URL"),
        ("sqlite:///private-test-value", "must use the postgresql+psycopg driver"),
        (
            "postgresql+psycopg://example@localhost:private-test-value/database",
            "must be a valid PostgreSQL URL",
        ),
    ],
)
def test_startup_hides_invalid_database_configuration(
    monkeypatch: pytest.MonkeyPatch, database_url: str, message: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", database_url)
    with pytest.raises(RuntimeError) as error:
        create_app()
    assert message in str(error.value)
    assert "private-test-value" not in str(error.value)
