#!/usr/bin/env python3
"""Deterministic offline behavior judge for `android-app`."""

from __future__ import annotations

import hashlib
import os
import subprocess
from pathlib import Path

FIXED_PATH = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"
CACHE_DIR = Path("/home/spark/.cache/kurocat-judge-target")
JUDGE_TMP = Path("/home/spark/.cache/kurocat-judge-tmp")
TEST_REL = "tests/android/AndroidBehaviorTest.kt"
PROD_RELS = (
    "android/app/src/main/java/com/kurocat/pet/KuroPrivacyRules.kt",
    "android/app/src/main/java/com/kurocat/pet/KuroStudioSchema.kt",
)


def build_env() -> dict[str, str]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    JUDGE_TMP.mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env["PATH"] = FIXED_PATH
    env["TMPDIR"] = str(JUDGE_TMP)
    env["JAVA_TOOL_OPTIONS"] = f"-Djava.io.tmpdir={JUDGE_TMP}"
    return env


def ensure_compiled_jar(repo_root: Path, env: dict[str, str]) -> tuple[Path | None, str | None]:
    prod_files = [repo_root / rel for rel in PROD_RELS]
    test_file = repo_root / TEST_REL
    digest = hashlib.sha256()
    for p in (*prod_files, test_file):
        if not p.is_file():
            return None, f"missing source {p}"
        digest.update(p.name.encode("utf-8") + b"\0")
        digest.update(p.read_bytes() + b"\0")
    key = digest.hexdigest()[:16]
    jar_path = CACHE_DIR / f"android-tests-{key}.jar"
    if jar_path.is_file() and jar_path.stat().st_size > 0:
        return jar_path, None

    tmp_jar = JUDGE_TMP / f"android-tests-{key}-{os.getpid()}.jar"
    try:
        proc = subprocess.run(
            ["kotlinc", *[str(p) for p in prod_files], str(test_file), "-include-runtime", "-d", str(tmp_jar)],
            cwd=repo_root,
            env=env,
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0 or not tmp_jar.is_file():
            err_lines = (proc.stderr or proc.stdout).strip().splitlines()
            msg = err_lines[-1][:200] if err_lines else f"kotlinc exit {proc.returncode}"
            return None, msg
        tmp_jar.replace(jar_path)
    finally:
        if tmp_jar.exists():
            tmp_jar.unlink(missing_ok=True)

    # Keep cache bounded to most recent 6 jars
    existing = sorted(CACHE_DIR.glob("android-tests-*.jar"), key=lambda p: p.stat().st_mtime, reverse=True)
    for stale in existing[6:]:
        stale.unlink(missing_ok=True)

    return jar_path, None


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

    jar_path, compile_err = ensure_compiled_jar(repo_root, env)
    if compile_err is not None or jar_path is None:
        fallback = target_case or f"{TEST_REL}::compile"
        return emit_and_exit([("ERROR", fallback, compile_err or "compile failed")])

    cmd = ["java", f"-Djava.io.tmpdir={JUDGE_TMP}", "-jar", str(jar_path)]
    if target_case:
        if not target_case.startswith(f"{TEST_REL}::"):
            return emit_and_exit([("ERROR", target_case, f"unknown suite for {target_case}")])
        fn_name = target_case.split("::", 1)[1]
        cmd.extend(["--case", fn_name])

    proc = subprocess.run(cmd, cwd=repo_root, env=env, capture_output=True, text=True)
    outcomes: list[tuple[str, str, str]] = []
    for line in proc.stdout.splitlines():
        if not line.startswith("RESULT\t"):
            continue
        parts = line.split("\t", 3)
        if len(parts) < 4:
            continue
        _, status, fn_name, msg = parts
        outcomes.append((status, f"{TEST_REL}::{fn_name}", msg.strip()))

    if not outcomes:
        err_lines = (proc.stderr or proc.stdout).strip().splitlines()
        msg = err_lines[-1][:200] if err_lines else f"java exit {proc.returncode}"
        return emit_and_exit([("ERROR", target_case or TEST_REL, msg)])

    return emit_and_exit(outcomes)


if __name__ == "__main__":
    raise SystemExit(main())
