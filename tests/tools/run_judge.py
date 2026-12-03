#!/usr/bin/env python3
"""Deterministic offline behavior judge for `build-tools`."""

from __future__ import annotations

import importlib.util
import os
from pathlib import Path

FIXED_PATH = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"
JUDGE_TMP = "/home/spark/.cache/kurocat-judge-tmp"
SUITE_REL = "tests/tools/test_build_tools.py"


def main() -> int:
    Path(JUDGE_TMP).mkdir(parents=True, exist_ok=True)
    os.environ["PATH"] = FIXED_PATH
    os.environ["TMPDIR"] = JUDGE_TMP

    repo_root = Path(__file__).resolve().parents[2]
    suite_path = repo_root / SUITE_REL
    target_case = os.environ.get("AGENT_READY_CASE", "").strip()

    try:
        spec = importlib.util.spec_from_file_location("kurocat_test_build_tools", suite_path)
        assert spec is not None and spec.loader is not None
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        all_tests = list(mod.ALL_TESTS)
    except Exception as exc:  # noqa: BLE001
        fallback = target_case or SUITE_REL
        msg = f"{exc.__class__.__name__}: {exc}".replace("\n", " ")[:200]
        print("COLLECTED 1")
        print(f"ERROR {fallback} - {msg}")
        return 1

    if target_case:
        if not target_case.startswith(f"{SUITE_REL}::"):
            print("COLLECTED 1")
            print(f"ERROR {target_case} - unknown suite")
            return 1
        wanted = target_case.split("::", 1)[1]
        selected = [(name, fn) for name, fn in all_tests if name == wanted]
        if not selected:
            print("COLLECTED 1")
            print(f"ERROR {target_case} - case not found")
            return 1
    else:
        selected = all_tests

    outcomes: list[tuple[str, str, str]] = []
    for name, fn in selected:
        case_id = f"{SUITE_REL}::{name}"
        try:
            fn()
            outcomes.append(("PASS", case_id, ""))
        except AssertionError as exc:
            msg = (str(exc) or "assertion failed").replace("\n", " ")[:200]
            outcomes.append(("FAIL", case_id, msg))
        except Exception as exc:  # noqa: BLE001
            msg = f"{exc.__class__.__name__}: {exc}".replace("\n", " ")[:200]
            outcomes.append(("ERROR", case_id, msg))

    print(f"COLLECTED {len(outcomes)}")
    failed = False
    for kind, case_id, msg in outcomes:
        if kind == "PASS":
            print(f"PASS {case_id}")
        elif kind == "FAIL":
            failed = True
            print(f"FAIL {case_id} - {msg}")
        else:
            failed = True
            print(f"ERROR {case_id} - {msg}")
    return 1 if failed or not outcomes else 0


if __name__ == "__main__":
    raise SystemExit(main())
