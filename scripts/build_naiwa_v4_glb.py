#!/usr/bin/env python3
"""Build watertight Parametric-Lofted Naiwa V4 3D sculpt (.glb) calibrated 1:1 to IMG_7646.jpeg."""

from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
import trimesh


def smoothstep(e0: float, e1: float, x: np.ndarray | float) -> np.ndarray | float:
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x: np.ndarray | float, mu: float, sig: float) -> np.ndarray | float:
    return np.exp(-0.5 * ((x - mu) / sig) ** 2)


def build_lofted_naiwa_v4_body(n_rings: int = 148, n_seg: int = 96) -> trimesh.Trimesh:
    u_lin = np.linspace(0.004, 0.996, n_rings)
    y_min, y_max = 0.02, 1.275

    verts, colors = [], []
    c_body = np.array([242, 204, 92], dtype=np.float32)
    c_crown = np.array([246, 215, 108], dtype=np.float32)
    c_hip = np.array([232, 176, 72], dtype=np.float32)
    c_cream = np.array([228, 200, 144], dtype=np.float32)
    c_blush = np.array([224, 152, 86], dtype=np.float32)
    c_mouth = np.array([86, 56, 26], dtype=np.float32)

    thetas = np.linspace(0.0, 2.0 * np.pi, n_seg, endpoint=False)
    sin_t = np.sin(thetas)
    cos_t = np.cos(thetas)

    for u in u_lin:
        top_t = np.clip((u - 0.855) / 0.145, 0.0, 1.0)
        bot_t = np.clip((0.16 - u) / 0.16, 0.0, 1.0)
        cap_top = np.sqrt(np.maximum(1.0 - top_t * top_t, 0.0))
        cap_bot = np.sqrt(np.maximum(1.0 - bot_t * bot_t, 0.0))
        cap_env = cap_top * cap_bot

        y = y_min + (y_max - y_min) * u

        head_band = smoothstep(0.84, 1.12, y)
        belly_bulge = gauss(y, 0.44, 0.28)
        neck_pinch = gauss(y, 0.96, 0.11)

        rx_core = 0.198 * head_band + 0.260 * (1.0 - head_band) + 0.235 * belly_bulge - 0.024 * neck_pinch
        rz_core = 0.202 * head_band + 0.242 * (1.0 - head_band) + 0.218 * belly_bulge - 0.028 * neck_pinch

        rx_base = rx_core * cap_env
        rz_base = rz_core * cap_env

        cz = (
            -0.032 * smoothstep(0.76, 1.22, y)
            + 0.088 * gauss(y, 0.45, 0.26)
            - 0.038 * gauss(y, 0.97, 0.09)
        )

        eye_h = gauss(y, 1.168, 0.044)
        eye_ang = np.exp(-((thetas - 0.58) ** 2) / 0.10) + np.exp(-((thetas - (2 * np.pi - 0.58)) ** 2) / 0.10)

        front_snout_w = np.clip(cos_t, 0.0, 1.0) ** 1.75
        upper_lip = 0.046 * gauss(y, 1.118, 0.024) * smoothstep(1.090, 1.106, y)
        lower_lip = 0.012 * gauss(y, 1.076, 0.018)
        mouth_groove = -0.018 * gauss(y, 1.096, 0.0065) * (np.clip(cos_t, 0.0, 1.0) ** 2.2)

        rx = rx_base + 0.010 * eye_h * eye_ang * cap_top
        rz = rz_base + 0.012 * eye_h * eye_ang * cap_top + (upper_lip + lower_lip + mouth_groove) * front_snout_w * cap_top

        xs = rx * sin_t
        zs = cz + rz * cos_t
        ys = np.full_like(xs, y)
        verts.append(np.stack([xs, ys, zs], axis=1))

        crown_t = float(smoothstep(0.96, 1.25, y))
        hip_t = float(1.0 - smoothstep(0.08, 0.44, y)) * 0.38
        base_c = c_body * (1.0 - crown_t) + c_crown * crown_t
        base_c = base_c * (1.0 - hip_t) + c_hip * hip_t

        belly_r = np.hypot(xs / 0.345, (ys - 0.50) / 0.345)
        belly_m = ((1.0 - smoothstep(0.86, 0.99, belly_r)) * smoothstep(0.06, 0.20, zs))[:, None]
        ring_c = base_c[None, :] * (1.0 - belly_m) + c_cream[None, :] * belly_m

        blush_r = np.hypot((np.abs(xs) - 0.098) / 0.052, (ys - 1.118) / 0.030)
        blush_m = ((1.0 - smoothstep(0.2, 1.0, blush_r)) * smoothstep(0.08, 0.16, zs) * 0.30)[:, None]
        ring_c = ring_c * (1.0 - blush_m) + c_blush[None, :] * blush_m

        mouth_m = (
            gauss(ys, 1.096, 0.005)
            * (1.0 - smoothstep(0.082, 0.112, np.abs(xs)))
            * smoothstep(0.11, 0.17, zs)
        )[:, None]
        ring_c = ring_c * (1.0 - mouth_m * 0.92) + c_mouth[None, :] * (mouth_m * 0.92)
        colors.append(ring_c)

    verts_arr = np.vstack(verts)
    colors_arr = np.vstack(colors)
    bot_pole = np.array([[0.0, y_min, verts[0][:, 2].mean()]])
    top_pole = np.array([[0.0, y_max, verts[-1][:, 2].mean()]])
    verts_all = np.vstack([verts_arr, bot_pole, top_pole])
    colors_all = np.vstack([colors_arr, colors[0].mean(axis=0, keepdims=True), colors[-1].mean(axis=0, keepdims=True)])
    bot_idx, top_idx = len(verts_arr), len(verts_arr) + 1

    faces = []
    for j in range(n_seg):
        jn = (j + 1) % n_seg
        faces.append([bot_idx, jn, j])
    for i in range(n_rings - 1):
        r0, r1 = i * n_seg, (i + 1) * n_seg
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            faces.append([r0 + j, r0 + jn, r1 + jn])
            faces.append([r0 + j, r1 + jn, r1 + j])
    last_r = (n_rings - 1) * n_seg
    for j in range(n_seg):
        jn = (j + 1) % n_seg
        faces.append([last_r + j, last_r + jn, top_idx])

    mesh = trimesh.Trimesh(vertices=verts_all, faces=np.array(faces, dtype=np.int32), process=False)
    rgba = np.ones((len(verts_all), 4), dtype=np.uint8) * 255
    rgba[:, :3] = np.clip(colors_all, 0, 255).astype(np.uint8)
    mesh.visual.vertex_colors = rgba
    return mesh


def build_naiwa_v4_glb(out_path: Path) -> dict[str, int | str | bool]:
    body_mesh = build_lofted_naiwa_v4_body()
    meshes = [body_mesh]

    for side in (-1.0, 1.0):
        eye = trimesh.creation.icosphere(subdivisions=3, radius=0.055)
        ev = eye.vertices.copy()
        ev[:, 2] *= 0.90
        yaw = side * 0.52
        cy, sy = np.cos(yaw), np.sin(yaw)
        rx = ev[:, 0] * cy + ev[:, 2] * sy
        rz = -ev[:, 0] * sy + ev[:, 2] * cy
        ev[:, 0], ev[:, 2] = rx, rz
        center = np.array([side * 0.098, 1.168, 0.112])
        ev += center
        eye.vertices = ev

        n_loc = ev - center
        n_loc /= np.linalg.norm(n_loc, axis=1, keepdims=True) + 1e-9
        p_dir = np.array([side * 0.12, -0.05, 0.991])
        p_dir /= np.linalg.norm(p_dir)
        ang = np.arccos(np.clip(n_loc @ p_dir, -1.0, 1.0))
        ec = np.ones((len(ev), 4), dtype=np.uint8) * 255
        ec[:, :3] = np.array([134, 180, 122], dtype=np.uint8)
        ec[ang < 0.52, :3] = np.array([15, 16, 14], dtype=np.uint8)
        eye.visual.vertex_colors = ec
        meshes.append(eye)

    scene = trimesh.Scene()
    scene.add_geometry(meshes[0], node_name="naiwa_v4_torso_head")
    scene.add_geometry(meshes[1], node_name="naiwa_v4_eye_right")
    scene.add_geometry(meshes[2], node_name="naiwa_v4_eye_left")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    glb_bytes = scene.export(file_type="glb")
    out_path.write_bytes(glb_bytes)
    return {
        "path": str(out_path),
        "bytes": len(glb_bytes),
        "vertices": int(sum(len(m.vertices) for m in meshes)),
        "faces": int(sum(len(m.faces) for m in meshes)),
        "watertight_body": bool(body_mesh.is_watertight),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Parametric-Lofted Naiwa V4 .glb sculpt")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("docs/models/naiwa-v4-sculpt.glb"),
        help="Output .glb file path",
    )
    args = parser.parse_args()
    stats = build_naiwa_v4_glb(args.out)
    print(f"Built {stats['path']} ({stats['bytes']} bytes, {stats['vertices']} verts, {stats['faces']} faces, watertight={stats['watertight_body']})")


if __name__ == "__main__":
    main()
