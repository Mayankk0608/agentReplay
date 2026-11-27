"""Create private credentials for a new local Compose database."""

import os
from pathlib import Path
from secrets import token_urlsafe
from tempfile import NamedTemporaryFile

PASSWORD_KEYS = (
    "POSTGRES_PASSWORD",
    "MIGRATION_DB_PASSWORD",
    "API_DB_PASSWORD",
    "AGENTREPLAY_SECRET",
    "IDENTITY_ADMIN_PASSWORD",
)


def main() -> None:
    env_path = Path(__file__).resolve().parents[1] / ".env"

    with NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=env_path.parent, prefix=".env."
    ) as temporary:
        temporary.writelines(f"{key}={token_urlsafe(32)}\n" for key in PASSWORD_KEYS)
        temporary.flush()
        try:
            os.link(temporary.name, env_path)
        except FileExistsError:
            raise SystemExit(
                ".env already exists. Its contents were preserved."
            ) from None

    print("Created .env with local Compose credentials.")


if __name__ == "__main__":
    main()
