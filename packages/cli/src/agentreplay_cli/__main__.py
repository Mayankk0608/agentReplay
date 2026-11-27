import argparse
import hashlib
import importlib.util
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory, TemporaryFile
from typing import Any

from agentreplay_cli.bundle import canonical, fixture
from agentreplay_cli.suite import load_suite, verify


def run(
    source_path: Path,
    data: dict[str, Any],
    version: str,
    *,
    compare: bool = True,
    timeout: float = 5,
    expected_digest: str | None = None,
) -> dict[str, Any]:
    if not 0.1 <= timeout <= 15:
        return {
            "status": "unsupported",
            "message": "Choose a timeout between 0.1 and 15 seconds.",
        }
    try:
        with source_path.open("rb") as source_file:
            source = source_file.read(256 * 1024 + 1)
        if len(source) > 256 * 1024:
            return {
                "status": "unsupported",
                "message": "The trusted agent file exceeds the size limit.",
            }
        if compare and hashlib.sha256(source).hexdigest() != data["source_revision"]:
            return {
                "status": "mismatch",
                "message": "The trusted source file does not match the recorded digest.",
            }
        if (
            expected_digest is not None
            and hashlib.sha256(source).hexdigest() != expected_digest
        ):
            return {
                "status": "mismatch",
                "message": "The candidate file changed during verification.",
            }
        sdk = importlib.util.find_spec("agentreplay_sdk")
        sdk_path = str(Path(sdk.origin).parent.parent) if sdk and sdk.origin else ""
        body = canonical(
            {
                "fixture": data,
                "version": version,
                "compare": compare,
                "source": source.decode(),
                "sdk_path": sdk_path,
            }
        )
        with (
            TemporaryDirectory(prefix="agentreplay-") as directory,
            TemporaryFile() as output,
        ):
            child = subprocess.run(
                [sys.executable, "-IB", str(Path(__file__).with_name("worker.py"))],
                input=body,
                stdout=output,
                stderr=subprocess.DEVNULL,
                env={"LANG": "C.UTF-8"},
                cwd=directory,
                close_fds=True,
                timeout=timeout,
                check=False,
            )
            output.seek(0)
            result = json.loads(output.read(32769))
        if child.returncode or not isinstance(result, dict) or "status" not in result:
            return {
                "status": "unsupported",
                "message": "The isolated worker did not return a valid result.",
            }
        return result
    except subprocess.TimeoutExpired:
        return {"status": "timeout", "message": "The local replay timed out."}
    except (OSError, ValueError):
        return {
            "status": "unsupported",
            "message": "The isolated worker could not complete.",
        }


def main() -> int:
    parser = argparse.ArgumentParser(prog="agentreplay")
    commands = parser.add_subparsers(dest="command", required=True)
    replay = commands.add_parser("replay", help="reproduce a historical run offline")
    replay.add_argument("--bundle", required=True, type=Path)
    replay.add_argument(
        "--agent", required=True, type=Path, help="trusted UTF-8 Python source file"
    )
    replay.add_argument("--timeout", default=5, type=float)
    test = commands.add_parser(
        "test", help="execute an approved regression suite offline"
    )
    test.add_argument("--suite", required=True, type=Path)
    test.add_argument(
        "--agent", required=True, type=Path, help="trusted candidate source file"
    )
    test.add_argument("--candidate-version", required=True)
    test.add_argument(
        "--report", type=Path, help="path for the payload-free JSON report"
    )
    test.add_argument("--timeout", default=5, type=float)
    args = parser.parse_args()
    if args.command == "test":
        try:
            suite = load_suite(args.suite)
            report, code = verify(
                suite, args.agent, args.candidate_version, args.timeout, run
            )
            encoded = json.dumps(report)
            if args.report:
                args.report.write_text(encoded + "\n")
            print(encoded)
            return code
        except (OSError, ValueError) as error:
            print(json.dumps({"status": "invalid_suite", "message": str(error)}))
            return 2

    try:
        data = fixture(args.bundle)
    except ValueError as error:
        print(json.dumps({"status": "invalid_fixture", "message": str(error)}))
        return 2
    result = run(args.agent, data, data["agent_version"], timeout=args.timeout)
    print(json.dumps({"run_id": data["run_id"], **result}))
    return 0 if result["status"] == "reproduced" else 3


if __name__ == "__main__":
    raise SystemExit(main())
