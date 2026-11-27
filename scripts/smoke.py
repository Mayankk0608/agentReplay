"""Exercise the running Compose stack through its production entry points."""

import json
import subprocess
from html.parser import HTMLParser
from urllib.parse import urljoin
from urllib.request import urlopen


class Stylesheets(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.urls: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        href = attributes.get("href")
        if tag == "link" and attributes.get("rel") == "stylesheet" and href:
            self.urls.append(href)


def compose_output(*arguments: str) -> str:
    return subprocess.check_output(["docker", "compose", *arguments], text=True).strip()


def smoke() -> None:
    api = f"http://{compose_output('port', 'api', '8000')}"
    web = f"http://{compose_output('port', 'web', '3000')}"
    identity = f"http://{compose_output('port', 'identity', '8080')}/realms/agentreplay"
    mail = f"http://{compose_output('port', 'mail', '8025')}"

    for endpoint in ("live", "ready"):
        with urlopen(f"{api}/health/{endpoint}", timeout=5) as response:
            assert response.status == 200
            assert json.load(response) == {"status": "ok"}

    with urlopen(f"{identity}/.well-known/openid-configuration", timeout=5) as response:
        assert json.load(response)["issuer"] == identity
    with urlopen(f"{mail}/api/v1/messages", timeout=5) as response:
        assert isinstance(json.load(response)["messages"], list)

    with urlopen(web, timeout=5) as response:
        assert response.status == 200
        page = response.read().decode()
    assert "Debug the unpredictable." in page
    stylesheets = Stylesheets()
    stylesheets.feed(page)
    assert stylesheets.urls

    for stylesheet in stylesheets.urls:
        assert stylesheet.startswith("/_next/static/")
        with urlopen(urljoin(web, stylesheet), timeout=5) as response:
            assert response.status == 200
            assert response.headers.get_content_type() == "text/css"

    revision, restricted_api_role = compose_output(
        "exec",
        "-T",
        "--user",
        "postgres",
        "postgres",
        "psql",
        "-X",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        "agentreplay",
        "-c",
        "SELECT version_num FROM public.alembic_version",
        "-c",
        "SELECT NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb "
        "AND NOT has_schema_privilege(rolname, 'public', 'CREATE') "
        "FROM pg_roles WHERE rolname = 'agentreplay_api'",
    ).splitlines()
    head = compose_output("exec", "-T", "api", "alembic", "heads").split()[0]
    assert revision == head
    assert restricted_api_role == "t"
    print(
        f"Web and stylesheets served, API live and ready, Alembic revision {revision} applied."
    )
    print("The API database role has no schema creation or administrative privileges.")
    print("Keycloak discovery and the local verification email inbox responded.")


if __name__ == "__main__":
    smoke()
