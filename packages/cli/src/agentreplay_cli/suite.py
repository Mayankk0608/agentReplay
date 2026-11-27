import hashlib
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any
from uuid import UUID

from agentreplay_cli.bundle import read_json, validate

FIELD = re.compile(r"^[a-zA-Z0-9_.:-]{1,120}$")


def load_suite(path: Path) -> dict[str, Any]:
    try:
        suite = read_json(path)
        if not isinstance(suite, dict) or suite["suite_version"] != 1:
            raise ValueError("Unsupported suite format")
        UUID(suite["suite_id"])
        cases = suite["cases"]
        if not isinstance(cases, list) or not 1 <= len(cases) <= 10:
            raise ValueError("Unsupported number of cases")
        ids = set()
        for case in cases:
            case_id = UUID(case["id"])
            if (
                case_id in ids
                or type(case["revision"]) is not int
                or case["revision"] < 1
            ):
                raise ValueError("Invalid case identity or revision")
            ids.add(case_id)
            case["validated_fixture"] = validate(case["fixture"])
            rules = case["assertions"]
            if not isinstance(rules, list) or not 1 <= len(rules) <= 12:
                raise ValueError("Unsupported number of assertions")
            for rule in rules:
                kind, field, expected = rule["kind"], rule["field"], rule.get("value")
                if (
                    kind not in {"output_equals", "tool_used", "tool_forbidden"}
                    or not FIELD.fullmatch(field)
                    or (
                        kind == "output_equals"
                        and type(expected) not in (str, int, bool, type(None))
                    )
                    or (kind != "output_equals" and expected is not None)
                ):
                    raise ValueError("Invalid assertion")
        return suite
    except (OSError, ValueError, TypeError, KeyError, RecursionError) as error:
        raise ValueError("The approved regression suite is invalid.") from error


def verify(
    suite: dict[str, Any],
    source: Path,
    version: str,
    timeout: float,
    execute: Callable[..., dict[str, Any]],
) -> tuple[dict[str, Any], int]:
    if not FIELD.fullmatch(version):
        raise ValueError("Use a short candidate version identifier.")
    with source.open("rb") as stream:
        content = stream.read(256 * 1024 + 1)
    if len(content) > 256 * 1024:
        raise ValueError("The candidate exceeds the trusted source file limit.")
    digest = hashlib.sha256(content).hexdigest()
    reports = []
    code = 0
    for case in suite["cases"]:
        fixture = case["validated_fixture"]
        result = execute(
            source,
            fixture,
            version,
            compare=False,
            timeout=timeout,
            expected_digest=digest,
        )
        tested = []
        state = result["status"]
        if state != "executed":
            code = 3
        else:
            for index, rule in enumerate(case["assertions"], 1):
                field, kind = rule["field"], rule["kind"]
                if kind == "output_equals":
                    output, expected = result["output"], rule["value"]
                    passed = (
                        isinstance(output, dict)
                        and field in output
                        and type(output[field]) is type(expected)
                        and output[field] == expected
                    )
                elif kind == "tool_forbidden":
                    passed = field not in result["calls"]
                else:
                    passed = field in result["calls"]
                tested.append({"index": index, "kind": kind, "passed": passed})
            state = (
                "passed"
                if all(rule["passed"] for rule in tested)
                else "assertion_failed"
            )
            if state == "assertion_failed":
                code = max(code, 1)
        reports.append(
            {
                "case_id": case["id"],
                "revision": case["revision"],
                "fixture_sha256": case["fixture"]["sha256"],
                "status": state,
                "assertions": tested,
            }
        )
    return {
        "suite_id": suite["suite_id"],
        "candidate_version": version,
        "candidate_sha256": digest,
        "status": "passed"
        if code == 0
        else "assertion_failed"
        if code == 1
        else "replay_failed",
        "cases": reports,
    }, code
