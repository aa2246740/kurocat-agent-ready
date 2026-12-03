#!/usr/bin/env python3
"""Behavior tests for `build-tools` (`scripts/` and `.githooks/`)."""

from __future__ import annotations

import importlib.util
import os
import shutil
import stat
import subprocess
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
EXEC_TMP_BASE = Path("/home/spark/.cache/kurocat-judge-tmp")


def _load_sysroot_module():
    script_path = REPO_ROOT / "scripts" / "build-loongarch64-abi1-sysroot.py"
    spec = importlib.util.spec_from_file_location("kurocat_loongarch_sysroot", script_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_want_pkg_skips_libc_toolchains_and_docs() -> None:
    mod = _load_sysroot_module()
    assert mod.want_pkg("libgtk-3-dev") is True
    assert mod.want_pkg("libwebkit2gtk-4.0-37") is True
    assert mod.want_pkg("libc6-dev") is False
    assert mod.want_pkg("gcc-8-base") is False
    assert mod.want_pkg("gir1.2-gtk-3.0") is False
    assert mod.want_pkg("python3-gi") is False


def test_resolve_closure_follows_depends_and_virtual_provides() -> None:
    mod = _load_sysroot_module()
    sample_index = (
        "Package: libgtk-3-dev\n"
        "Depends: libgtk-3-0 (= 3.24.5-1), libc6 (>= 2.28), libjpeg-virtual | libFallback\n"
        "Filename: pool/main/g/gtk+3.0/libgtk-3-dev.deb\n"
        "Size: 1024\n\n"
        "Package: libgtk-3-0\n"
        "Depends: gir1.2-gtk-3.0, libatk1.0-0:any\n"
        "Filename: pool/main/g/gtk+3.0/libgtk-3-0.deb\n"
        "Size: 2048\n\n"
        "Package: libjpeg62-turbo-dev\n"
        "Provides: libjpeg-virtual\n"
        "Filename: pool/main/libj/libjpeg-turbo/libjpeg62-turbo-dev.deb\n"
        "Size: 512\n\n"
        "Package: libatk1.0-0\n"
        "Filename: pool/main/a/atk1.0/libatk1.0-0.deb\n"
        "Size: 768\n"
    )
    pkgs, provides = mod.parse_packages_index(sample_index)
    selected = mod.resolve_closure(pkgs, provides, ["libgtk-3-dev"])
    names = [m["Package"] for m in selected]
    assert names == ["libgtk-3-dev", "libgtk-3-0", "libjpeg62-turbo-dev", "libatk1.0-0"]


def test_fix_sysroot_rewrites_absolute_symlinks_and_gnu_ld_scripts() -> None:
    mod = _load_sysroot_module()
    EXEC_TMP_BASE.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="sysroot-test-", dir=str(EXEC_TMP_BASE)))
    try:
        lib_dir = tmp_dir / "lib" / "loongarch64-linux-gnu"
        usr_lib_dir = tmp_dir / "usr" / "lib" / "loongarch64-linux-gnu"
        lib_dir.mkdir(parents=True)
        usr_lib_dir.mkdir(parents=True)

        real_so = lib_dir / "libz.so.1.2.11"
        real_so.write_bytes(b"\x7fELF\x02\x01\x01\x00fake-elf")

        abs_symlink = usr_lib_dir / "libz.so"
        abs_symlink.symlink_to("/lib/loongarch64-linux-gnu/libz.so.1.2.11")

        ld_script = usr_lib_dir / "libpthread.so"
        ld_script.write_text(
            "/* GNU ld script */\nGROUP ( /lib/loongarch64-linux-gnu/libpthread.so.0 /usr/lib/loongarch64-linux-gnu/libpthread_nonshared.a )\n",
            encoding="utf-8",
        )

        fixed_links, fixed_scripts = mod.fix_sysroot_symlinks_and_ldscripts(tmp_dir)
        assert fixed_links == 1
        assert fixed_scripts == 1

        link_target = os.readlink(abs_symlink)
        assert not link_target.startswith("/")
        assert abs_symlink.resolve() == real_so.resolve()

        rewritten = ld_script.read_text(encoding="utf-8")
        assert f"{tmp_dir}/lib/loongarch64-linux-gnu/libpthread.so.0" in rewritten
        assert f"{tmp_dir}/usr/lib/loongarch64-linux-gnu/libpthread_nonshared.a" in rewritten
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _run_pre_push_hook(stdin_text: str, extra_env: dict[str, str] | None = None, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    hook_src = REPO_ROOT / ".githooks" / "pre-push"
    assert hook_src.is_file(), ".githooks/pre-push must exist"
    assert bool(hook_src.stat().st_mode & stat.S_IXUSR), ".githooks/pre-push must have executable bit (+x)"

    EXEC_TMP_BASE.mkdir(parents=True, exist_ok=True)
    exec_dir = Path(tempfile.mkdtemp(prefix="hook-exec-", dir=str(EXEC_TMP_BASE)))
    try:
        exec_hook = exec_dir / "pre-push"
        shutil.copy2(hook_src, exec_hook)
        exec_hook.chmod(exec_hook.stat().st_mode | stat.S_IXUSR)
        env = os.environ.copy()
        env.pop("KUROCAT_ALLOW_RELEASE_TAG", None)
        if extra_env:
            env.update(extra_env)
        return subprocess.run(
            [str(exec_hook), "origin", "https://example.invalid/kurocat.git"],
            cwd=cwd or REPO_ROOT,
            env=env,
            input=stdin_text,
            capture_output=True,
            text=True,
        )
    finally:
        shutil.rmtree(exec_dir, ignore_errors=True)


def test_pre_push_hook_blocks_unauthorized_release_tags_and_allows_authorized() -> None:
    tag_line = (
        "refs/tags/v5.1.9 1111111111111111111111111111111111111111 "
        "refs/tags/v5.1.9 0000000000000000000000000000000000000000\n"
    )
    blocked = _run_pre_push_hook(tag_line)
    assert blocked.returncode != 0
    assert "BLOCKED" in blocked.stderr

    allowed = _run_pre_push_hook(tag_line, extra_env={"KUROCAT_ALLOW_RELEASE_TAG": "1"})
    assert allowed.returncode == 0

    feature_line = (
        "refs/heads/feat/ui 1111111111111111111111111111111111111111 "
        "refs/heads/feat/ui 0000000000000000000000000000000000000000\n"
    )
    feat_ok = _run_pre_push_hook(feature_line)
    assert feat_ok.returncode == 0


def test_pre_push_hook_blocks_main_deletion_and_force_push() -> None:
    delete_main = (
        "(delete) 0000000000000000000000000000000000000000 "
        "refs/heads/main 1111111111111111111111111111111111111111\n"
    )
    del_res = _run_pre_push_hook(delete_main)
    assert del_res.returncode != 0
    assert "deleting protected branch" in del_res.stderr

    EXEC_TMP_BASE.mkdir(parents=True, exist_ok=True)
    git_dir = Path(tempfile.mkdtemp(prefix="hook-git-", dir=str(EXEC_TMP_BASE)))
    try:
        subprocess.run(["git", "init", "-q"], cwd=git_dir, check=True)
        subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=git_dir, check=True)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=git_dir, check=True)
        (git_dir / "a.txt").write_text("base\n", encoding="utf-8")
        subprocess.run(["git", "add", "a.txt"], cwd=git_dir, check=True)
        subprocess.run(["git", "commit", "-q", "-m", "base"], cwd=git_dir, check=True)
        base_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=git_dir, text=True).strip()

        (git_dir / "a.txt").write_text("remote\n", encoding="utf-8")
        subprocess.run(["git", "commit", "-am", "remote", "-q"], cwd=git_dir, check=True)
        remote_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=git_dir, text=True).strip()

        subprocess.run(["git", "checkout", "-q", "-b", "diverged", base_sha], cwd=git_dir, check=True)
        (git_dir / "b.txt").write_text("local\n", encoding="utf-8")
        subprocess.run(["git", "add", "b.txt"], cwd=git_dir, check=True)
        subprocess.run(["git", "commit", "-q", "-m", "local"], cwd=git_dir, check=True)
        local_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=git_dir, text=True).strip()

        ff_line = f"refs/heads/main {remote_sha} refs/heads/main {base_sha}\n"
        assert _run_pre_push_hook(ff_line, cwd=git_dir).returncode == 0

        non_ff_line = f"refs/heads/main {local_sha} refs/heads/main {remote_sha}\n"
        non_ff_res = _run_pre_push_hook(non_ff_line, cwd=git_dir)
        assert non_ff_res.returncode != 0
        assert "non-fast-forward" in non_ff_res.stderr
    finally:
        shutil.rmtree(git_dir, ignore_errors=True)


def test_parse_provides_with_version_constraint() -> None:
    mod = _load_sysroot_module()
    raw_index = (
        "Package: libgtk-3-dev\n"
        "Depends: libjpeg-dev, libturbojpeg0\n"
        "Filename: pool/main/g/gtk+3.0/libgtk-3-dev.deb\n"
        "Size: 1024\n\n"
        "Package: libjpeg62-turbo-dev\n"
        "Provides: libjpeg-dev(= 1:1.5.2-2), libturbojpeg0:any (= 1:1.5.2-2)\n"
        "Filename: pool/main/libj/libjpeg-turbo/libjpeg62-turbo-dev.deb\n"
        "Size: 512\n"
    )
    pkgs, provides = mod.parse_packages_index(raw_index)
    assert provides.get("libjpeg-dev") == "libjpeg62-turbo-dev"
    assert provides.get("libturbojpeg0") == "libjpeg62-turbo-dev"
    closure = mod.resolve_closure(pkgs, provides, ["libgtk-3-dev"])
    assert [m["Package"] for m in closure] == ["libgtk-3-dev", "libjpeg62-turbo-dev"]



def test_validate_studio_pack_cli_contract() -> None:
    cli_path = REPO_ROOT / "scripts" / "validate-studio-pack.mjs"
    assert cli_path.is_file(), "scripts/validate-studio-pack.mjs must exist"
    assert bool(cli_path.stat().st_mode & stat.S_IXUSR), "validate-studio-pack.mjs must be +x"

    env = os.environ.copy()
    env["PATH"] = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"

    EXEC_TMP_BASE.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="studio-cli-", dir=str(EXEC_TMP_BASE)))
    try:
        good_file = tmp_dir / "good.json"
        good_file.write_text(
            """{
              "skin": {
                "id": "shiba-buddy",
                "name": "柴柴",
                "furColor": "#e39b4b",
                "speciesArchetype": "shiba",
                "earSpring": { "stiffness": 2.2, "dragForce": 0.5, "gravityPower": 0.12, "center": "head" }
              },
              "customActions": [{
                "id": "shiba-wave",
                "durationMs": 900,
                "loop": true,
                "maxCycles": 3,
                "tracks": { "pawRPress": [{ "atMs": 0, "value": 0 }, { "atMs": 450, "value": 1 }] },
                "events": [{ "atMs": 450, "particle": "sparkle", "sound": "chirp" }]
              }],
              "equippedAccessories": { "neck": "cozy-scarf", "desk_right": "boba-tea" },
              "keyRotations": [{ "id": "thumb_r", "r": -22, "rx": 9.5, "ry": 3.75 }]
            }""",
            encoding="utf-8",
        )
        ok_res = subprocess.run(["node", str(cli_path), str(good_file)], env=env, capture_output=True, text=True)
        assert ok_res.returncode == 0, ok_res.stderr
        assert '"ok":true' in ok_res.stdout

        # loop=true without maxCycles -> exit 1
        bad_loop = subprocess.run(
            ["node", str(cli_path), "--stdin"],
            env=env,
            input='{"customActions":[{"id":"inf","durationMs":500,"loop":true,"tracks":{"tailWag":[{"atMs":0,"value":0.5}]}}]}',
            capture_output=True,
            text=True,
        )
        assert bad_loop.returncode == 1
        assert "maxCycles" in bad_loop.stderr

        # Rotated key without rx/ry -> exit 1
        bad_rot = subprocess.run(
            ["node", str(cli_path), "--stdin"],
            env=env,
            input='{"keyRotations":[{"id":"k1","r":12}]}',
            capture_output=True,
            text=True,
        )
        assert bad_rot.returncode == 1
        assert "rx and ry" in bad_rot.stderr

        # Oversized > 65536 bytes -> exit 2
        huge_file = tmp_dir / "huge.json"
        huge_file.write_text(" " * 66_000, encoding="utf-8")
        huge_res = subprocess.run(["node", str(cli_path), str(huge_file)], env=env, capture_output=True, text=True)
        assert huge_res.returncode == 2
        assert "Payload Too Large" in huge_res.stderr
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)



def test_validate_studio_pack_rejects_duplicate_ids_and_dual_desk_prop() -> None:
    cli_path = REPO_ROOT / "scripts" / "validate-studio-pack.mjs"
    env = os.environ.copy()
    env["PATH"] = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"

    dup_act = subprocess.run(
        ["node", str(cli_path), "--stdin"],
        env=env,
        input='{"customActions":[{"id":"hop","durationMs":400,"tracks":{"bodyPosY":[{"atMs":0,"value":0.2}]}},{"id":"hop","durationMs":500,"tracks":{"bodyPosY":[{"atMs":0,"value":0.3}]}}]}',
        capture_output=True,
        text=True,
    )
    assert dup_act.returncode == 1
    assert "Duplicate custom action id" in dup_act.stderr

    dual_desk = subprocess.run(
        ["node", str(cli_path), "--stdin"],
        env=env,
        input='{"equippedAccessories":{"desk_left":"coffee-mug","desk_right":"coffee-mug"}}',
        capture_output=True,
        text=True,
    )
    assert dual_desk.returncode == 1
    assert "cannot occupy both desk_left and desk_right" in dual_desk.stderr




def test_validate_naiwa_studio_pack_manifest() -> None:
    cli_path = REPO_ROOT / "scripts" / "validate-studio-pack.mjs"
    pack_path = REPO_ROOT / "naiwa-studio-pack.json"
    assert pack_path.is_file(), "naiwa-studio-pack.json must exist at repo root"
    env = os.environ.copy()
    env["PATH"] = "/home/spark/.local/bin:/home/spark/.local/node24/bin:/usr/local/cargo/bin:/usr/bin:/bin:/usr/sbin:/sbin"
    res = subprocess.run(["node", str(cli_path), str(pack_path)], env=env, capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
    assert '"ok":true' in res.stdout
    assert '"customActionCount":4' in res.stdout
    assert '"customAccessoryCount":6' in res.stdout



def test_build_naiwa_v4_watertight_glb() -> None:
    script_path = REPO_ROOT / "scripts" / "build_naiwa_v4_glb.py"
    assert script_path.is_file(), "scripts/build_naiwa_v4_glb.py must exist"
    spec = importlib.util.spec_from_file_location("build_naiwa_v4_glb", script_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    EXEC_TMP_BASE.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="naiwa-v4-glb-", dir=str(EXEC_TMP_BASE)))
    try:
        out_glb = tmp_dir / "naiwa-v4.glb"
        stats = mod.build_naiwa_v4_glb(out_glb)
        assert out_glb.is_file() and stats["bytes"] > 100_000
        assert stats["watertight_body"] is True
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


ALL_TESTS = [
    ("test_want_pkg_skips_libc_toolchains_and_docs", test_want_pkg_skips_libc_toolchains_and_docs),
    ("test_resolve_closure_follows_depends_and_virtual_provides", test_resolve_closure_follows_depends_and_virtual_provides),
    ("test_fix_sysroot_rewrites_absolute_symlinks_and_gnu_ld_scripts", test_fix_sysroot_rewrites_absolute_symlinks_and_gnu_ld_scripts),
    ("test_pre_push_hook_blocks_unauthorized_release_tags_and_allows_authorized", test_pre_push_hook_blocks_unauthorized_release_tags_and_allows_authorized),
    ("test_pre_push_hook_blocks_main_deletion_and_force_push", test_pre_push_hook_blocks_main_deletion_and_force_push),
    ("test_parse_provides_with_version_constraint", test_parse_provides_with_version_constraint),
    ("test_validate_studio_pack_cli_contract", test_validate_studio_pack_cli_contract),
    ("test_validate_studio_pack_rejects_duplicate_ids_and_dual_desk_prop", test_validate_studio_pack_rejects_duplicate_ids_and_dual_desk_prop),
    ("test_validate_naiwa_studio_pack_manifest", test_validate_naiwa_studio_pack_manifest),
    ("test_build_naiwa_v4_watertight_glb", test_build_naiwa_v4_watertight_glb),
]
