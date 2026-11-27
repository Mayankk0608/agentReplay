"""Child process for strict replay. This file runs in an isolated interpreter."""

import argparse  # noqa: F401 - available to the trusted entry point
import ctypes
import errno
import hashlib  # noqa: F401 - available to the trusted entry point after seccomp
import importlib
import json
import os
import platform
import resource
import socket
import sys
from pathlib import Path  # noqa: F401 - available to the trusted entry point
from types import ModuleType, SimpleNamespace
from typing import Any

SYSCALLS = (
    "read",
    "write",
    "readv",
    "writev",
    "close",
    "fstat",
    "lseek",
    "brk",
    "mmap",
    "munmap",
    "mprotect",
    "madvise",
    "mremap",
    "futex",
    "getrandom",
    "clock_gettime",
    "gettimeofday",
    "rt_sigaction",
    "rt_sigprocmask",
    "rt_sigreturn",
    "sigaltstack",
    "getpid",
    "gettid",
    "sched_yield",
    "exit",
    "exit_group",
)


def configure_isolation() -> None:
    if sys.platform != "linux" or platform.machine() not in {"x86_64", "aarch64"}:
        raise RuntimeError("Strict replay requires supported Linux and libseccomp.")
    resource.setrlimit(resource.RLIMIT_CPU, (2, 3))
    resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    # The supervisor passes no extra file descriptors. Protect against inherited state as well.
    os.closerange(3, 65536)
    lib = ctypes.CDLL("libseccomp.so.2")
    lib.seccomp_init.argtypes = (ctypes.c_uint,)
    lib.seccomp_init.restype = ctypes.c_void_p
    lib.seccomp_syscall_resolve_name.argtypes = (ctypes.c_char_p,)
    lib.seccomp_rule_add.argtypes = (
        ctypes.c_void_p,
        ctypes.c_uint,
        ctypes.c_int,
        ctypes.c_uint,
    )
    lib.seccomp_load.argtypes = (ctypes.c_void_p,)
    lib.seccomp_release.argtypes = (ctypes.c_void_p,)
    deny = 0x00050000 | errno.EPERM
    allow = 0x7FFF0000
    context = lib.seccomp_init(deny)
    if not context:
        raise RuntimeError("Could not prepare the strict replay filter.")
    try:
        for syscall in SYSCALLS:
            number = lib.seccomp_syscall_resolve_name(syscall.encode())
            if number < 0 or lib.seccomp_rule_add(context, allow, number, 0) != 0:
                raise RuntimeError("Could not configure the strict replay filter.")
        if lib.seccomp_load(context) != 0:
            raise RuntimeError("The operating system refused the strict replay filter.")
    finally:
        lib.seccomp_release(context)

    # Fail closed if either platform guard is ineffective.
    try:
        connection = socket.socket()
    except PermissionError:
        pass
    else:
        connection.close()
        raise RuntimeError("The operating system allowed socket creation.")
    try:
        handle = os.open(os.devnull, os.O_RDONLY)
    except PermissionError:
        pass
    else:
        os.close(handle)
        raise RuntimeError("The operating system allowed filesystem access.")


def encoding(value: Any) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()


class Mismatch(BaseException):
    """Separates replay failure from an application exception."""


class StrictReplay:
    def __init__(self, calls: list[dict[str, Any]]) -> None:
        self.calls = calls
        self.index = 0
        self.failed = False
        self.mismatch: str | None = None
        self.observed: list[str] = []
        self.event_id: str | None = None

    def stop(self, reason: str) -> None:
        self.mismatch = self.mismatch or reason
        raise Mismatch(self.mismatch)

    def take(self, kind: str, name: str, arguments: dict[str, Any]) -> Any:
        if self.mismatch:
            self.stop(self.mismatch)
        if self.index == len(self.calls):
            self.stop("The agent requested an extra boundary call.")
        call = self.calls[self.index]
        self.event_id = call["event_id"]
        try:
            matched = encoding(arguments) == encoding(call["arguments"])
        except (TypeError, ValueError, RecursionError):
            self.stop("The agent supplied unsupported boundary arguments.")
        if call["kind"] != kind or call["site"] != name or not matched:
            self.stop("The requested boundary differs from the recording.")
        self.observed.append(name)
        self.index += 1
        return call["result"]

    def function(self, name: str, call: Any) -> Any:
        return call()

    def tool(
        self, name: str, arguments: dict[str, Any], call: Any, capture: Any = None
    ) -> Any:
        return self.take("tool.call", name, arguments)

    def model_response(
        self, name: str, client: Any, *, model: str, input: str, capture: Any = None
    ) -> Any:
        return SimpleNamespace(
            **self.take("model.call", name, {"model": model, "input": input})
        )

    def checkpoint(self, name: str, values: Any, capture: Any = None) -> None:
        pass

    def failure(self, name: str) -> None:
        self.failed = True

    def complete(self) -> None:
        if self.mismatch:
            self.stop(self.mismatch)
        if self.index != len(self.calls):
            self.event_id = self.calls[self.index]["event_id"]
            self.stop("The agent finished with recorded boundary calls remaining.")


def result(payload: dict[str, Any]) -> None:
    output = encoding(payload)
    if len(output) > 32768:
        output = encoding(
            {"status": "unsupported", "message": "The worker output exceeds the limit."}
        )
    sys.stdout.buffer.write(output)
    sys.stdout.buffer.flush()


def main() -> None:
    try:
        request = json.loads(sys.stdin.buffer.read())
        if request["sdk_path"]:
            # Resolve and import the locally installed SDK before file access is disabled.
            sys.path.insert(0, request["sdk_path"])
            importlib.import_module("agentreplay_sdk")
        source = compile(request["source"], "<trusted replay agent>", "exec")
        configure_isolation()
    except (OSError, ValueError, RuntimeError):
        result(
            {
                "status": "unsafe",
                "message": "The worker could not initialize strict isolation.",
            }
        )
        return

    scope = StrictReplay(request["fixture"]["boundaries"])
    try:
        user = ModuleType("agentreplay_trusted_agent")
        sys.modules[user.__name__] = user
        exec(source, user.__dict__)
        entry = user.__dict__.get("agentreplay_entry")
        if not callable(entry):
            scope.stop("The agentreplay_entry function is missing.")
        output = entry(scope, request["fixture"]["input"], request["version"])
        scope.complete()
        outcome = "error" if scope.failed else "ok"
        if request["compare"] and (
            encoding(output) != encoding(request["fixture"]["recorded_output"])
            or outcome != request["fixture"]["recorded_outcome"]
        ):
            scope.stop("The application outcome differs from the recording.")
        result(
            {
                "status": "reproduced" if request["compare"] else "executed",
                "outcome": outcome,
                "output": output,
                "calls": scope.observed,
            }
        )
    except Mismatch:
        result(
            {
                "status": "mismatch",
                "message": scope.mismatch,
                "event_id": scope.event_id,
                "matched_calls": scope.index,
            }
        )
    except BaseException:
        result(
            {
                "status": "unsupported",
                "message": "The trusted agent failed inside strict isolation.",
                "event_id": scope.event_id,
                "matched_calls": scope.index,
            }
        )


if __name__ == "__main__":
    main()
