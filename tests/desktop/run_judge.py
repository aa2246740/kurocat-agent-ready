#!/usr/bin/env python3
"""Deterministic offline behavior judge for `desktop-app`."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

FIXED_PATH = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"
CARGO_TARGET = "/home/spark/.cache/kurocat-judge-target"
JUDGE_TMP = "/home/spark/.cache/kurocat-judge-tmp"
JS_SUITE_REL = "tests/desktop/desktop_behavior.test.mjs"
IGNORED_NETWORK_TESTS = ("live_check_latest_update_uses_native_http",)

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


def map_rust_case(repo_root: Path, cargo_name: str) -> str:
    parts = cargo_name.split("::")
    fn_name = parts[-1]
    mod_name = parts[0]
    candidate = repo_root / "src-tauri" / "src" / f"{mod_name}.rs"
    if candidate.is_file():
        text = candidate.read_text(encoding="utf-8", errors="replace")
        if f"fn {fn_name}" in text:
            return f"src-tauri/src/{mod_name}.rs::{fn_name}"
    return f"src-tauri/src/lib.rs::{fn_name}"


def list_js_cases(repo_root: Path, env: dict[str, str]) -> tuple[list[str], str | None]:
    proc = subprocess.run(
        ["node", JS_SUITE_REL, "--list"],
        cwd=repo_root,
        env=env,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        return [], err[-1][:200] if err else f"node exit {proc.returncode}"
    names = [f"{JS_SUITE_REL}::{ln.strip()}" for ln in proc.stdout.splitlines() if ln.strip()]
    return names, None


def run_js_cases(repo_root: Path, env: dict[str, str], only_fn: str | None = None) -> tuple[list[tuple[str, str, str]], str | None]:
    cmd = ["node", JS_SUITE_REL]
    if only_fn is not None:
        cmd.extend(["--case", only_fn])
    proc = subprocess.run(cmd, cwd=repo_root, env=env, capture_output=True, text=True)
    outcomes: list[tuple[str, str, str]] = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue
        case_id = f"{JS_SUITE_REL}::{obj['name']}"
        outcomes.append((obj["status"], case_id, obj.get("message", "")))
    if not outcomes and proc.returncode != 0:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        return [], err[-1][:200] if err else f"node exit {proc.returncode}"
    return outcomes, None


def list_rust_cases(repo_root: Path, env: dict[str, str]) -> tuple[dict[str, str], str | None]:
    skip_args: list[str] = []
    for ignored in IGNORED_NETWORK_TESTS:
        skip_args.extend(["--skip", ignored])
    proc = subprocess.run(
        ["cargo", "test", "--manifest-path", "src-tauri/Cargo.toml", "--lib", "--", *skip_args, "--list"],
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
            case_id = map_rust_case(repo_root, cargo_name)
            mapping[case_id] = cargo_name
    return mapping, None


def run_rust_cases(
    repo_root: Path,
    env: dict[str, str],
    mapping: dict[str, str],
    only_case: str | None = None,
) -> tuple[list[tuple[str, str, str]], str | None]:
    reverse = {v: k for k, v in mapping.items()}
    if only_case is not None:
        cargo_name = mapping.get(only_case)
        if not cargo_name:
            return [], f"unknown case {only_case}"
        cmd = [
            "cargo",
            "test",
            "--manifest-path",
            "src-tauri/Cargo.toml",
            "--lib",
            cargo_name,
            "--",
            "--exact",
            "--test-threads=1",
        ]
    else:
        skip_args: list[str] = []
        for ignored in IGNORED_NETWORK_TESTS:
            skip_args.extend(["--skip", ignored])
        cmd = [
            "cargo",
            "test",
            "--manifest-path",
            "src-tauri/Cargo.toml",
            "--lib",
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
        case_id = reverse.get(cargo_name) or map_rust_case(repo_root, cargo_name)
        if status == "ok":
            outcomes.append(("PASS", case_id, ""))
        else:
            outcomes.append(("FAIL", case_id, "assertion failed"))
    if not outcomes and proc.returncode != 0:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        return [], err[-1][:200] if err else f"cargo test exit {proc.returncode}"
    return outcomes, None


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

    if target_case:
        if target_case.startswith(f"{JS_SUITE_REL}::"):
            fn_name = target_case.split("::", 1)[1]
            outcomes, err = run_js_cases(repo_root, env, only_fn=fn_name)
            if err is not None:
                return emit_and_exit([("ERROR", target_case, err)])
            if not outcomes:
                return emit_and_exit([("ERROR", target_case, "case not found")])
            return emit_and_exit(outcomes)

        mapping, err = list_rust_cases(repo_root, env)
        if err is not None:
            return emit_and_exit([("ERROR", target_case, err)])
        outcomes, err = run_rust_cases(repo_root, env, mapping, only_case=target_case)
        if err is not None:
            return emit_and_exit([("ERROR", target_case, err)])
        return emit_and_exit(outcomes)

    js_outcomes, js_err = run_js_cases(repo_root, env)
    if js_err is not None:
        return emit_and_exit([("ERROR", JS_SUITE_REL, js_err)])

    mapping, rust_err = list_rust_cases(repo_root, env)
    if rust_err is not None:
        return emit_and_exit(js_outcomes + [("ERROR", "src-tauri/src/lib.rs", rust_err)])

    rust_outcomes, run_err = run_rust_cases(repo_root, env, mapping)
    if run_err is not None:
        return emit_and_exit(js_outcomes + [("ERROR", "src-tauri/src/lib.rs", run_err)])

    return emit_and_exit(js_outcomes + rust_outcomes)


if __name__ == "__main__":
    raise SystemExit(main())
