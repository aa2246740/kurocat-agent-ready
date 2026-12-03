#!/usr/bin/env python3
"""Deterministic offline behavior judge for `kylin-shell` (`src-kylin/`)."""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

FIXED_PATH = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"
CARGO_TARGET = "/home/spark/.cache/kurocat-judge-target"
JUDGE_TMP = "/home/spark/.cache/kurocat-judge-tmp"

# Shared desktop modules re-included via #[path = "../../src-tauri/src/..."] are judged by desktop-app;
# kylin-shell judges strictly the tests owned under `src-kylin/src/`.
SHARED_TAURI_MOD_PREFIXES = (
    "bubble_headroom::",
    "cats::",
    "companion_hooks::",
    "config::",
    "game_detect::",
    "gamepad::",
    "handover_stage::",
    "i18n::",
    "input_hook::",
    "mcp::",
    "obs::",
    "privacy::",
    "studio::",
    "updater::",
)

_TEST_RESULT_RE = re.compile(r"^test (\S+) \.\.\. (ok|FAILED)$")


def build_env() -> dict[str, str]:
    Path(CARGO_TARGET).mkdir(parents=True, exist_ok=True)
    Path(JUDGE_TMP).mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env["PATH"] = FIXED_PATH
    env["CARGO_HOME"] = "/usr/local/cargo"
    env["RUSTUP_HOME"] = "/usr/local/rustup"
    env["CARGO_TARGET_DIR"] = CARGO_TARGET
    env["RUSTC_TMPDIR"] = JUDGE_TMP
    env["TMPDIR"] = JUDGE_TMP
    return env


def map_kylin_case(cargo_name: str) -> str | None:
    if any(cargo_name.startswith(prefix) for prefix in SHARED_TAURI_MOD_PREFIXES):
        return None
    fn_name = cargo_name.split("::")[-1]
    if cargo_name.startswith("bridge_server::tests::"):
        return f"src-kylin/src/bridge_server_test.rs::{fn_name}"
    if cargo_name.startswith("app::tests::"):
        return f"src-kylin/src/app.rs::{fn_name}"
    if cargo_name.startswith("tests::"):
        return f"src-kylin/src/main.rs::{fn_name}"
    mod_name = cargo_name.split("::")[0]
    return f"src-kylin/src/{mod_name}.rs::{fn_name}"


def list_kylin_cases(repo_root: Path, env: dict[str, str]) -> tuple[dict[str, str], str | None]:
    skip_args: list[str] = []
    for prefix in SHARED_TAURI_MOD_PREFIXES:
        skip_args.extend(["--skip", prefix])
    proc = subprocess.run(
        ["cargo", "test", "--manifest-path", "src-kylin/Cargo.toml", "--bin", "KuroCat", "--", *skip_args, "--list"],
        cwd=repo_root,
        env=env,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        return {}, err[-1][:200] if err else f"cargo list exit {proc.returncode}"
    mapping: dict[str, str] = {}
    for line in proc.stdout.splitlines():
        line = line.strip()
        if line.endswith(": test"):
            cargo_name = line[: -len(": test")].strip()
            mapped = map_kylin_case(cargo_name)
            if mapped:
                mapping[mapped] = cargo_name
    return mapping, None


def emit_and_exit(outcomes: list[tuple[str, str, str]]) -> int:
    print(f"COLLECTED {len(outcomes)}")
    failed = False
    for kind, case_id, msg in outcomes:
        if kind == "PASS":
            print(f"PASS {case_id}")
        elif kind == "FAIL":
            failed = True
            detail = f" - {msg}" if msg else ""
            print(f"FAIL {case_id}{detail}")
        else:
            failed = True
            detail = f" - {msg}" if msg else ""
            print(f"ERROR {case_id}{detail}")
    return 1 if failed or not outcomes else 0


def main() -> int:
    repo_root = Path(__file__).resolve().parents[2]
    env = build_env()
    target_case = os.environ.get("AGENT_READY_CASE", "").strip()

    mapping, err = list_kylin_cases(repo_root, env)
    if err is not None:
        fallback = target_case or "src-kylin/src/main.rs"
        return emit_and_exit([("ERROR", fallback, err)])

    reverse = {v: k for k, v in mapping.items()}
    if target_case:
        cargo_name = mapping.get(target_case)
        if not cargo_name:
            return emit_and_exit([("ERROR", target_case, f"unknown case {target_case}")])
        cmd = [
            "cargo",
            "test",
            "--manifest-path",
            "src-kylin/Cargo.toml",
            "--bin",
            "KuroCat",
            cargo_name,
            "--",
            "--exact",
            "--test-threads=1",
        ]
    else:
        skip_args: list[str] = []
        for prefix in SHARED_TAURI_MOD_PREFIXES:
            skip_args.extend(["--skip", prefix])
        cmd = [
            "cargo",
            "test",
            "--manifest-path",
            "src-kylin/Cargo.toml",
            "--bin",
            "KuroCat",
            "--",
            *skip_args,
            "--test-threads=1",
        ]

    proc = subprocess.run(cmd, cwd=repo_root, env=env, capture_output=True, text=True)
    combined = (proc.stdout or "") + "\n" + (proc.stderr or "")
    outcomes: list[tuple[str, str, str]] = []
    for line in combined.splitlines():
        m = _TEST_RESULT_RE.match(line.strip())
        if not m:
            continue
        cargo_name, status = m.group(1), m.group(2)
        case_id = reverse.get(cargo_name) or map_kylin_case(cargo_name)
        if not case_id:
            continue
        if status == "ok":
            outcomes.append(("PASS", case_id, ""))
        else:
            outcomes.append(("FAIL", case_id, "assertion failed"))

    if not outcomes and proc.returncode != 0:
        err_lines = (proc.stderr or proc.stdout).strip().splitlines()
        msg = err_lines[-1][:200] if err_lines else f"cargo exit {proc.returncode}"
        return emit_and_exit([("ERROR", target_case or "src-kylin/src/main.rs", msg)])

    return emit_and_exit(outcomes)


if __name__ == "__main__":
    raise SystemExit(main())
