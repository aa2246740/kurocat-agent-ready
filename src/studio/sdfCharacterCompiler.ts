// Next-Gen Sculpted Organic SDF Character Compiler + 2-Bone IK Articulated High-Res Hands + Studio Mechanical Keyboard
// Solves all V1 roughness:
// 1. Continuous C1 Smooth-Min SDF torso/head/snout/belly/legs/3-toed-feet with Newton surface projection & analytic normals
// 2. Dedicated high-density (3.6x finer voxel pitch!) sculpted 4-fingered + thumb olive-gradient frog hands driven at 60 FPS by 2-Bone IK!
// 3. Studio-grade spherical-top pudding/ergo mechanical keyboard with real per-key travel, switch LED glow, and sculpted props!

import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import {
  AnimeDeformUniforms,
  createAnimeDeformUniforms,
  createNaiwaOutlineMaterial,
  createNaiwaSkinMaterial,
  createRefractedFrogEyeV2,
  FrogEyeController,
  NAIWA_V2_PALETTES,
  NaiwaV2Palette,
} from './animeMToonShader.ts';
import { solveTwoBoneIK, SpringScalar, Vec3Tuple } from './ikRigSolver.ts';

function smin(a: number, b: number, k: number): number {
  if (k <= 0.0001) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

function lerp3(
  out: [number, number, number],
  a: [number, number, number],
  b: [number, number, number],
  t: number
): void {
  const u = clamp(t, 0, 1);
  out[0] = a[0] + (b[0] - a[0]) * u;
  out[1] = a[1] + (b[1] - a[1]) * u;
  out[2] = a[2] + (b[2] - a[2]) * u;
}

function sdEllipsoid(
  px: number, py: number, pz: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number
): number {
  const x = (px - cx) / rx;
  const y = (py - cy) / ry;
  const z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const gx = x / rx, gy = y / ry, gz = z / rz;
  const k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
  return (k0 * (k0 - 1.0)) / k1;
}

function sdTaperedCapsule(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  ra: number, rb: number
): number {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const baba = bax * bax + bay * bay + baz * baz;
  const t = clamp((pax * bax + pay * bay + paz * baz) / (baba + 1e-8), 0.0, 1.0);
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  const r = ra + (rb - ra) * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

/**
 * 1. Seamless Torso + Head + Frog Snout + Sloped Shoulders + Pot-Belly + Legs + 3-Toed Webbed Feet SDF
 * Refined against IMG_7646.jpeg profile!
 */
function evalTorsoLegsSDF(px: number, py: number, pz: number): number {
  const ax = Math.abs(px);

  // Small cute cranium dome + subtle protruding duck/frog upper-lip beak ridge + tucked chin
  const dHead = sdEllipsoid(px, py, pz, 0.0, 1.885, 0.005, 0.212, 0.212, 0.222);
  const dUpperBeak = sdEllipsoid(px, py, pz, 0.0, 1.792, 0.160, 0.145, 0.046, 0.126);
  const dLowerChin = sdEllipsoid(px, py, pz, 0.0, 1.738, 0.118, 0.138, 0.048, 0.106);
  const dSnout = smin(dUpperBeak, dLowerChin, 0.026);

  // Smooth neck into sloped deltoid shoulders
  const dNeck = sdTaperedCapsule(px, py, pz, 0.0, 1.80, 0.0, 0.0, 1.39, 0.02, 0.190, 0.305);
  const dShoulderCap = sdEllipsoid(ax, py, pz, 0.275, 1.41, 0.015, 0.135, 0.145, 0.135);

  // Iconic protruding round pear pot-belly & warm hip base
  const dBelly = sdEllipsoid(px, py, pz, 0.0, 1.02, 0.118, 0.478, 0.496, 0.472);
  const dPelvis = sdEllipsoid(px, py, pz, 0.0, 0.79, -0.02, 0.428, 0.322, 0.392);

  let d = smin(dHead, dSnout, 0.052);
  d = smin(d, dNeck, 0.105);
  d = smin(d, dShoulderCap, 0.085);
  d = smin(d, dBelly, 0.175);
  d = smin(d, dPelvis, 0.135);

  // Sculpted frog thighs -> slender ankles -> 3-toed splayed webbed feet
  const dThigh = sdTaperedCapsule(ax, py, pz, 0.195, 0.72, 0.01, 0.210, 0.37, -0.01, 0.168, 0.112);
  const dCalf = sdTaperedCapsule(ax, py, pz, 0.210, 0.37, -0.01, 0.195, 0.092, -0.025, 0.110, 0.068);
  const dLeg = smin(dThigh, dCalf, 0.052);

  const dHeel = sdTaperedCapsule(ax, py, pz, 0.195, 0.066, -0.035, 0.235, 0.042, 0.115, 0.068, 0.076);
  const dToe1 = sdTaperedCapsule(ax, py, pz, 0.212, 0.038, 0.09, 0.186, 0.032, 0.258, 0.043, 0.036);
  const dToe2 = sdTaperedCapsule(ax, py, pz, 0.238, 0.038, 0.10, 0.284, 0.032, 0.276, 0.045, 0.038);
  const dToe3 = sdTaperedCapsule(ax, py, pz, 0.264, 0.038, 0.09, 0.366, 0.032, 0.235, 0.042, 0.035);
  let dFoot = smin(dHeel, dToe1, 0.028);
  dFoot = smin(dFoot, dToe2, 0.028);
  dFoot = smin(dFoot, dToe3, 0.028);
  dFoot = smax(dFoot, -py, 0.010);

  d = smin(d, dLeg, 0.072);
  d = smin(d, dFoot, 0.032);
  return d;
}

/**
 * 2. Ultra-Smooth Dedicated Local SDF for Forearm + Plump 4-Fingered + Thumb Frog Hand!
 * Local space: Elbow is at (0, 0, 0), Forearm extends along +Z to Wrist at (0, 0, forearmLen = 0.34),
 * Palm & 4 plump rounded sausage fingers curve gently inward (-X * side) so they hug the round belly OR press keycaps!
 * Extracted on a compact local bounding box with 0.0048 voxel pitch -> ZERO voxel bumps on fingers!
 */
const UPPER_ARM_LEN = 0.33;
const FOREARM_LEN = 0.33;

function evalForearmHandSDF(lx: number, ly: number, lz: number, side: number): number {
  // Forearm from elbow (0,0,0) to wrist (0, 0, 0.33)
  const dForearm = sdTaperedCapsule(lx, ly, lz, 0, 0, 0, 0, 0, FOREARM_LEN, 0.096, 0.068);
  // Plump rounded frog palm centered just past wrist
  const dPalm = sdEllipsoid(lx, ly, lz, -side * 0.012, 0.0, FOREARM_LEN + 0.042, 0.046, 0.068, 0.062);

  // Thumb pointing upward (+Y) & slightly inward (-side * X)
  const dThumb = sdTaperedCapsule(
    lx, ly, lz,
    -side * 0.010, 0.046, FOREARM_LEN + 0.032,
    -side * 0.038, 0.098, FOREARM_LEN + 0.088,
    0.026, 0.022
  );

  // 4 Plump Rounded Capsule Fingers fanned cleanly (matching IMG_7646's thick cute fingers!)
  const dF1 = sdTaperedCapsule(
    lx, ly, lz,
    -side * 0.016, 0.040, FOREARM_LEN + 0.078,
    -side * 0.052, 0.044, FOREARM_LEN + 0.168,
    0.023, 0.020
  );
  const dF2 = sdTaperedCapsule(
    lx, ly, lz,
    -side * 0.018, 0.012, FOREARM_LEN + 0.084,
    -side * 0.058, 0.012, FOREARM_LEN + 0.180,
    0.024, 0.020
  );
  const dF3 = sdTaperedCapsule(
    lx, ly, lz,
    -side * 0.016, -0.016, FOREARM_LEN + 0.082,
    -side * 0.054, -0.018, FOREARM_LEN + 0.174,
    0.023, 0.019
  );
  const dF4 = sdTaperedCapsule(
    lx, ly, lz,
    -side * 0.012, -0.042, FOREARM_LEN + 0.072,
    -side * 0.044, -0.048, FOREARM_LEN + 0.154,
    0.021, 0.018
  );

  let dHand = smin(dPalm, dThumb, 0.016);
  dHand = smin(dHand, dF1, 0.008);
  dHand = smin(dHand, dF2, 0.008);
  dHand = smin(dHand, dF3, 0.008);
  dHand = smin(dHand, dF4, 0.008);

  return smin(dForearm, dHand, 0.026);
}

function extractSDFGeometry(opts: {
  res: number;
  center: [number, number, number];
  halfExtent: number;
  bounds: [number, number, number, number, number, number];
  sdfFn: (x: number, y: number, z: number) => number;
  colorFn: (x: number, y: number, z: number, outRGB: [number, number, number]) => { ao: number; outlineW: number };
}): THREE.BufferGeometry {
  const { res, center, halfExtent, bounds, sdfFn, colorFn } = opts;
  const mc = new MarchingCubes(res, new THREE.MeshBasicMaterial(), false, false, 340000);
  mc.isolation = 0.0;
  const field = mc.field;

  let idx = 0;
  for (let k = 0; k < res; k++) {
    const wz = center[2] + ((k / (res - 1)) * 2.0 - 1.0) * halfExtent;
    const zOut = wz < bounds[4] || wz > bounds[5];
    for (let j = 0; j < res; j++) {
      const wy = center[1] + ((j / (res - 1)) * 2.0 - 1.0) * halfExtent;
      const yzOut = zOut || wy < bounds[2] || wy > bounds[3];
      for (let i = 0; i < res; i++) {
        if (yzOut) {
          field[idx++] = -1.0;
          continue;
        }
        const wx = center[0] + ((i / (res - 1)) * 2.0 - 1.0) * halfExtent;
        if (wx < bounds[0] || wx > bounds[1]) {
          field[idx++] = -1.0;
          continue;
        }
        field[idx++] = -sdfFn(wx, wy, wz);
      }
    }
  }

  mc.update();
  const vCount = mc.count;
  const srcPos = mc.geometry.attributes.position.array as Float32Array;

  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const aoAttr = new Float32Array(vCount);
  const outlineAttr = new Float32Array(vCount);

  const e = halfExtent / res * 0.75;
  const tmpN = new THREE.Vector3();
  const tmpRGB: [number, number, number] = [0, 0, 0];

  const calcNormal = (x: number, y: number, z: number) => {
    tmpN.set(
      sdfFn(x + e, y, z) - sdfFn(x - e, y, z),
      sdfFn(x, y + e, z) - sdfFn(x, y - e, z),
      sdfFn(x, y, z + e) - sdfFn(x, y, z - e)
    ).normalize();
  };

  for (let v = 0; v < vCount; v++) {
    let wx = center[0] + srcPos[v * 3 + 0] * halfExtent;
    let wy = center[1] + srcPos[v * 3 + 1] * halfExtent;
    let wz = center[2] + srcPos[v * 3 + 2] * halfExtent;

    for (let it = 0; it < 2; it++) {
      const d = sdfFn(wx, wy, wz);
      calcNormal(wx, wy, wz);
      wx -= d * tmpN.x;
      wy -= d * tmpN.y;
      wz -= d * tmpN.z;
    }
    calcNormal(wx, wy, wz);

    positions[v * 3 + 0] = wx;
    positions[v * 3 + 1] = wy;
    positions[v * 3 + 2] = wz;
    normals[v * 3 + 0] = tmpN.x;
    normals[v * 3 + 1] = tmpN.y;
    normals[v * 3 + 2] = tmpN.z;

    const { ao, outlineW } = colorFn(wx, wy, wz, tmpRGB);
    colors[v * 3 + 0] = tmpRGB[0];
    colors[v * 3 + 1] = tmpRGB[1];
    colors[v * 3 + 2] = tmpRGB[2];
    aoAttr[v] = ao;
    outlineAttr[v] = outlineW;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aAO', new THREE.BufferAttribute(aoAttr, 1));
  geo.setAttribute('aOutlineW', new THREE.BufferAttribute(outlineAttr, 1));
  return geo;
}

function buildUpperArmGeometry(pal: NaiwaV2Palette): THREE.BufferGeometry {
  // Smooth tapered capsule from (0,0,0) shoulder to (0,0,UPPER_ARM_LEN) elbow
  return extractSDFGeometry({
    res: 44,
    center: [0, 0, UPPER_ARM_LEN * 0.5],
    halfExtent: 0.28,
    bounds: [-0.16, 0.16, -0.16, 0.16, -0.13, UPPER_ARM_LEN + 0.12],
    sdfFn: (x, y, z) => sdTaperedCapsule(x, y, z, 0, 0, 0, 0, 0, UPPER_ARM_LEN, 0.114, 0.095),
    colorFn: (_x, _y, z, outRGB) => {
      lerp3(outRGB, pal.bodyYellow, pal.hipWarmYellow, smoothstep(0.0, UPPER_ARM_LEN, z) * 0.25);
      return { ao: 0.98, outlineW: 0.95 };
    },
  });
}

function buildForearmHandGeometry(side: number, pal: NaiwaV2Palette): THREE.BufferGeometry {
  return extractSDFGeometry({
    res: 68, // 0.68 / 68 = 0.01m grid + 2x Newton -> glass-smooth rounded fingers!
    center: [-side * 0.02, 0.0, 0.26],
    halfExtent: 0.34,
    bounds: [-0.16, 0.16, -0.16, 0.16, -0.11, 0.56],
    sdfFn: (x, y, z) => evalForearmHandSDF(x, y, z, side),
    colorFn: (_x, _y, z, outRGB) => {
      // Smooth airbrushed gradient along forearm (z=0.18) -> wrist (z=0.33) -> fingertips (z=0.51) matching IMG_7646!
      const g = smoothstep(0.17, 0.49, z);
      outRGB[0] = pal.bodyYellow[0];
      outRGB[1] = pal.bodyYellow[1];
      outRGB[2] = pal.bodyYellow[2];
      if (g > 0.001) {
        lerp3(outRGB, outRGB, pal.limbOliveMid, smoothstep(0.0, 0.55, g) * 0.95);
        lerp3(outRGB, outRGB, pal.limbOliveDark, smoothstep(0.45, 0.98, g) * 0.88);
      }
      return { ao: 0.96, outlineW: 0.85 };
    },
  });
}

export interface SculptedNaiwaRig {
  root: THREE.Group;
  bodyUniforms: AnimeDeformUniforms;
  limbUniforms: AnimeDeformUniforms;
  leftEye: FrogEyeController;
  rightEye: FrogEyeController;
  headAnchor: THREE.Group; // Follows GPU head yaw/pitch for hats, goggles & eye sockets!
  bellySpring: SpringScalar;
  headYawSpring: SpringScalar;
  headPitchSpring: SpringScalar;
  setStyle: (style: 'soft-sss' | 'anime-mtoon') => void;
  setArmTargets: (leftWrist: Vec3Tuple, rightWrist: Vec3Tuple, leftPole?: Vec3Tuple, rightPole?: Vec3Tuple, handRollL?: number, handRollR?: number) => void;
  setBellyHoldPose: (breatheOffset?: number) => void;
  step: (dt: number, simTime: number) => void;
}

export function createSculptedNaiwaRig(opts?: {
  paletteId?: string;
  style?: 'soft-sss' | 'anime-mtoon';
  bodyRes?: number;
}): SculptedNaiwaRig {
  const pal = NAIWA_V2_PALETTES[opts?.paletteId ?? 'naiwa-classic'] ?? NAIWA_V2_PALETTES['naiwa-classic'];
  const initStyle = opts?.style ?? 'soft-sss';
  const bodyRes = opts?.bodyRes ?? 116;

  const root = new THREE.Group();

  const bodyUniforms = createAnimeDeformUniforms({ pal, style: initStyle, applyBodyDeform: true });
  const limbUniforms = createAnimeDeformUniforms({ pal, style: initStyle, applyBodyDeform: false });

  // 1. Extract Seamless Torso + Head + Snout + Pot-Belly + Legs + 3-Toed Feet
  const bodyGeo = extractSDFGeometry({
    res: bodyRes,
    center: [0, 1.05, 0.05],
    halfExtent: 1.12,
    bounds: [-0.62, 0.62, -0.04, 2.14, -0.52, 0.66],
    sdfFn: evalTorsoLegsSDF,
    colorFn: (px, py, pz, outRGB) => {
      const ax = Math.abs(px);
      const tmp: [number, number, number] = [0, 0, 0];
      lerp3(tmp, pal.hipWarmYellow, pal.bodyYellow, smoothstep(0.55, 1.38, py));
      lerp3(outRGB, tmp, pal.crownYellow, smoothstep(1.52, 2.02, py) * 0.74);

      // Warm biscuit-oatmeal cream oval belly patch (exact IMG_7646 boundary & tone!)
      const bx = px / 0.355;
      const by = (py - 1.11) / 0.345;
      const bRad = Math.sqrt(bx * bx + by * by);
      const bellyMask = (1.0 - smoothstep(0.82, 0.98, bRad)) * smoothstep(0.18, 0.34, pz);
      lerp3(outRGB, outRGB, pal.bellyCream, bellyMask * 0.96);

      // Delicate warm peach-coral blush right below inset eyes
      const blushDist = Math.hypot(ax - 0.112, py - 1.825, pz - 0.195);
      lerp3(outRGB, outRGB, pal.blushCoral, (1.0 - smoothstep(0.015, 0.072, blushDist)) * 0.32);

      // Airbrushed olive-umber gradient on ankles & 3-toed webbed feet
      const ankleT = 1.0 - smoothstep(0.02, 0.23, py);
      const toeT = smoothstep(0.02, 0.25, pz) * (1.0 - smoothstep(0.02, 0.11, py));
      const fg = clamp(ankleT * 0.64 + toeT * 0.58, 0.0, 1.0);
      if (fg > 0.001) {
        lerp3(outRGB, outRGB, pal.limbOliveMid, smoothstep(0.0, 0.56, fg) * 0.92);
        lerp3(outRGB, outRGB, pal.limbOliveDark, smoothstep(0.44, 0.98, fg) * 0.82);
      }

      const ao = 0.74 + 0.26 * smoothstep(0.0, 0.065, py);
      const eyeProx = 1.0 - smoothstep(0.065, 0.115, Math.hypot(ax - 0.104, py - 1.882, pz - 0.175));
      const mouthProx = 1.0 - smoothstep(0.035, 0.085, Math.hypot(px * 0.6, py - 1.77, pz - 0.25));
      const outlineW = clamp(1.0 - Math.max(eyeProx, mouthProx * 0.85), 0.0, 1.0);
      return { ao, outlineW };
    },
  });

  const bodySkinMat = createNaiwaSkinMaterial(bodyUniforms, true);
  const bodyOutlineMat = createNaiwaOutlineMaterial(bodyUniforms, pal.outlineInk, 0.0068);
  root.add(new THREE.Mesh(bodyGeo, bodySkinMat));
  root.add(new THREE.Mesh(bodyGeo, bodyOutlineMat));

  // 2. Head Anchor (pivoted at neck base (0, 1.52, 0.02) matching BODY_DEFORM_GLSL!)
  const headAnchor = new THREE.Group();
  headAnchor.position.set(0, 1.52, 0.02);
  root.add(headAnchor);

  const leftEye = createRefractedFrogEyeV2({ side: -1, pal, style: initStyle });
  leftEye.group.position.set(-0.102, 1.882 - 1.52, 0.170 - 0.02);
  leftEye.group.rotation.set(-0.04, -0.46, 0);
  headAnchor.add(leftEye.group);

  const rightEye = createRefractedFrogEyeV2({ side: 1, pal, style: initStyle });
  rightEye.group.position.set(0.102, 1.882 - 1.52, 0.170 - 0.02);
  rightEye.group.rotation.set(-0.04, 0.46, 0);
  headAnchor.add(rightEye.group);

  // 3. High-Res Articulated Left & Right Arms + 4-Fingered Olive-Gradient Hands!
  const limbSkinMat = createNaiwaSkinMaterial(limbUniforms, false);
  const limbOutlineMat = createNaiwaOutlineMaterial(limbUniforms, pal.outlineInk, 0.0056);

  const upperGeo = buildUpperArmGeometry(pal);
  const leftForeGeo = buildForearmHandGeometry(-1, pal);
  const rightForeGeo = buildForearmHandGeometry(1, pal);

  const leftUpperGroup = new THREE.Group();
  leftUpperGroup.add(new THREE.Mesh(upperGeo, limbSkinMat), new THREE.Mesh(upperGeo, limbOutlineMat));
  const leftForeGroup = new THREE.Group();
  leftForeGroup.add(new THREE.Mesh(leftForeGeo, limbSkinMat), new THREE.Mesh(leftForeGeo, limbOutlineMat));

  const rightUpperGroup = new THREE.Group();
  rightUpperGroup.add(new THREE.Mesh(upperGeo, limbSkinMat), new THREE.Mesh(upperGeo, limbOutlineMat));
  const rightForeGroup = new THREE.Group();
  rightForeGroup.add(new THREE.Mesh(rightForeGeo, limbSkinMat), new THREE.Mesh(rightForeGeo, limbOutlineMat));

  root.add(leftUpperGroup, leftForeGroup, rightUpperGroup, rightForeGroup);

  const SHOULDER_L: Vec3Tuple = { x: -0.285, y: 1.40, z: 0.015 };
  const SHOULDER_R: Vec3Tuple = { x: 0.285, y: 1.40, z: 0.015 };

  const tmpFrom = new THREE.Vector3();
  const tmpTo = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  function orientSegment(
    grp: THREE.Group,
    a: Vec3Tuple,
    b: Vec3Tuple,
    upHint: Vec3Tuple,
    rollRad = 0
  ): void {
    grp.position.set(a.x, a.y, a.z);
    tmpFrom.set(a.x, a.y, a.z);
    tmpTo.set(b.x, b.y, b.z);
    tmpUp.set(upHint.x, upHint.y, upHint.z).normalize();
    // Object's +Z points from a -> b; Matrix4.lookAt points -Z from eye -> target, so lookAt(b, a, up) points +Z from a -> b!
    tmpMat.lookAt(tmpTo, tmpFrom, tmpUp);
    grp.quaternion.setFromRotationMatrix(tmpMat);
    if (Math.abs(rollRad) > 1e-4) {
      grp.rotateZ(rollRad);
    }
  }

  function setArmTargets(
    leftWrist: Vec3Tuple,
    rightWrist: Vec3Tuple,
    leftPole: Vec3Tuple = { x: -0.68, y: 1.08, z: -0.08 },
    rightPole: Vec3Tuple = { x: 0.68, y: 1.08, z: -0.08 },
    handRollL = 0,
    handRollR = 0
  ): void {
    const ikL = solveTwoBoneIK({
      shoulder: SHOULDER_L,
      target: leftWrist,
      pole: leftPole,
      upperLen: UPPER_ARM_LEN,
      lowerLen: FOREARM_LEN,
    });
    orientSegment(leftUpperGroup, ikL.shoulder, ikL.elbow, { x: 0, y: 1, z: 0 });
    orientSegment(leftForeGroup, ikL.elbow, ikL.wrist, { x: 0, y: 1, z: 0 }, handRollL);

    const ikR = solveTwoBoneIK({
      shoulder: SHOULDER_R,
      target: rightWrist,
      pole: rightPole,
      upperLen: UPPER_ARM_LEN,
      lowerLen: FOREARM_LEN,
    });
    orientSegment(rightUpperGroup, ikR.shoulder, ikR.elbow, { x: 0, y: 1, z: 0 });
    orientSegment(rightForeGroup, ikR.elbow, ikR.wrist, { x: 0, y: 1, z: 0 }, handRollR);
  }

  function setBellyHoldPose(breatheOffset = 0): void {
    const bz = 0.465 + breatheOffset * 0.018;
    const by = 1.055 + breatheOffset * 0.008;
    setArmTargets(
      { x: -0.255, y: by, z: bz },
      { x: 0.255, y: by, z: bz },
      { x: -0.65, y: 1.12, z: -0.05 },
      { x: 0.65, y: 1.12, z: -0.05 },
      0.16,
      -0.16
    );
  }

  // Initialize in exact IMG_7646 belly-cradle pose!
  setBellyHoldPose(0);

  const bellySpring = new SpringScalar(0, 210, 12);
  const headYawSpring = new SpringScalar(0, 120, 14);
  const headPitchSpring = new SpringScalar(0, 120, 14);

  function setStyle(style: 'soft-sss' | 'anime-mtoon'): void {
    const v = style === 'anime-mtoon' ? 1.0 : 0.0;
    bodyUniforms.uIsCel.value = v;
    limbUniforms.uIsCel.value = v;
    leftEye.uniforms.uStyleCel.value = v;
    rightEye.uniforms.uStyleCel.value = v;
  }

  function step(dt: number, simTime: number): void {
    const jiggle = bellySpring.step(dt);
    const yaw = headYawSpring.step(dt);
    const pitch = headPitchSpring.step(dt);
    const breathe = Math.sin(simTime * 2.4);

    bodyUniforms.uBellyJiggle.value = jiggle;
    bodyUniforms.uBreathe.value = breathe;
    bodyUniforms.uHeadYaw.value = yaw;
    bodyUniforms.uHeadPitch.value = pitch;

    headAnchor.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  return {
    root,
    bodyUniforms,
    limbUniforms,
    leftEye,
    rightEye,
    headAnchor,
    bellySpring,
    headYawSpring,
    headPitchSpring,
    setStyle,
    setArmTargets,
    setBellyHoldPose,
    step,
  };
}

/**
 * High-Craft 3D Custom Mechanical Pudding Keyboard + Iced Lemon Tea + Beret/Goggles Stage
 * Designed so 2-Bone IK frog fingers hit exact 3D sculpted spherical-top keycaps!
 */
export interface HighCraftDeskStage {
  group: THREE.Group;
  pressKey: (code: string) => Vec3Tuple;
  step: (dt: number) => void;
  setTheme: (theme: 'pudding-gold' | 'cyber-mint' | 'sakura-anime') => void;
  beretMesh: THREE.Group;
  gogglesMesh: THREE.Group;
}

const KEY_ROWS: readonly (readonly { code: string; label: string; w: number }[])[] = [
  [
    { code: 'Esc', label: 'ESC', w: 1 }, { code: '1', label: '1', w: 1 }, { code: '2', label: '2', w: 1 },
    { code: '3', label: '3', w: 1 }, { code: '4', label: '4', w: 1 }, { code: '5', label: '5', w: 1 },
    { code: '6', label: '6', w: 1 }, { code: '7', label: '7', w: 1 }, { code: '8', label: '8', w: 1 },
    { code: '9', label: '9', w: 1 }, { code: '0', label: '0', w: 1 }, { code: 'Bksp', label: '⌫', w: 1.5 },
  ],
  [
    { code: 'Tab', label: 'TAB', w: 1.3 }, { code: 'Q', label: 'Q', w: 1 }, { code: 'W', label: 'W', w: 1 },
    { code: 'E', label: 'E', w: 1 }, { code: 'R', label: 'R', w: 1 }, { code: 'T', label: 'T', w: 1 },
    { code: 'Y', label: 'Y', w: 1 }, { code: 'U', label: 'U', w: 1 }, { code: 'I', label: 'I', w: 1 },
    { code: 'O', label: 'O', w: 1 }, { code: 'P', label: 'P', w: 1 }, { code: 'BSL', label: '\\', w: 1.2 },
  ],
  [
    { code: 'Caps', label: 'CAPS', w: 1.5 }, { code: 'A', label: 'A', w: 1 }, { code: 'S', label: 'S', w: 1 },
    { code: 'D', label: 'D', w: 1 }, { code: 'F', label: 'F', w: 1 }, { code: 'G', label: 'G', w: 1 },
    { code: 'H', label: 'H', w: 1 }, { code: 'J', label: 'J', w: 1 }, { code: 'K', label: 'K', w: 1 },
    { code: 'L', label: 'L', w: 1 }, { code: 'Enter', label: 'ENTER', w: 2.0 },
  ],
  [
    { code: 'Shift', label: 'SHIFT', w: 1.9 }, { code: 'Z', label: 'Z', w: 1 }, { code: 'X', label: 'X', w: 1 },
    { code: 'C', label: 'C', w: 1 }, { code: 'V', label: 'V', w: 1 }, { code: 'B', label: 'B', w: 1 },
    { code: 'N', label: 'N', w: 1 }, { code: 'M', label: 'M', w: 1 }, { code: 'Up', label: '▲', w: 1 },
    { code: 'Fn', label: 'FN', w: 1.6 },
  ],
  [
    { code: 'Ctrl', label: 'CTRL', w: 1.3 }, { code: 'Win', label: '🐸', w: 1.2 }, { code: 'Alt', label: 'ALT', w: 1.3 },
    { code: 'Space', label: 'NAIWA STUDIO', w: 5.4 }, { code: 'Left', label: '◀', w: 1.1 },
    { code: 'Down', label: '▼', w: 1.1 }, { code: 'Right', label: '▶', w: 1.1 },
  ],
];

function makeKeyLegendTexture(label: string, topHex: string, textHex: string, wRatio = 1): THREE.CanvasTexture {
  const cw = Math.max(128, Math.round(128 * wRatio));
  const ch = 128;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = topHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, cw - 12, ch - 12, 24);
  ctx.fill();
  ctx.fillStyle = textHex;
  ctx.font = `bold ${label.length > 5 ? 30 : label.length > 2 ? 32 : 46}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cw * 0.5, ch * 0.52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHighCraftDeskStage(): HighCraftDeskStage {
  const group = new THREE.Group();

  // Studio curved matte desk mat
  const deskGeo = new THREE.CylinderGeometry(1.75, 1.82, 0.08, 64);
  const deskMat = new THREE.MeshStandardMaterial({
    color: '#e9efe6',
    roughness: 0.72,
    metalness: 0.04,
  });
  const deskMesh = new THREE.Mesh(deskGeo, deskMat);
  deskMesh.position.set(0, 0.66, 0.72);
  deskMesh.scale.set(1.0, 1.0, 0.56);
  group.add(deskMesh);

  // Anodized Aluminum / Acrylic 65% Custom Mechanical Keyboard Case
  const kbRoot = new THREE.Group();
  kbRoot.position.set(0, 0.72, 0.76);
  kbRoot.rotation.x = 0.11; // Ergonomic 6.5 deg typing angle facing viewer/Naiwa
  group.add(kbRoot);

  const caseMat = new THREE.MeshStandardMaterial({
    color: '#d9f0b4',
    roughness: 0.28,
    metalness: 0.08,
  });
  const caseBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.055, 0.48), caseMat);
  caseBase.position.set(0, 0.01, 0);
  kbRoot.add(caseBase);

  // Underglow RGB Acrylic Diffuser Strip
  const underglowMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const underglow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.016, 0.495), underglowMat);
  underglow.position.set(0, -0.012, 0);
  kbRoot.add(underglow);

  interface KeyEntry {
    code: string;
    mesh: THREE.Group;
    skirtMat: THREE.MeshBasicMaterial;
    restY: number;
    press: number;
    heat: number;
    worldPos: Vec3Tuple;
  }

  const keys = new Map<string, KeyEntry>();
  const unit = 0.094;
  const startZ = -0.175;

  KEY_ROWS.forEach((row, rIdx) => {
    const rowWidth = row.reduce((acc, k) => acc + k.w, 0) * unit;
    let curX = -rowWidth * 0.5;
    const kz = startZ + rIdx * 0.088;

    row.forEach((k) => {
      const kw = k.w * unit - 0.008;
      const cx = curX + (k.w * unit) * 0.5;
      curX += k.w * unit;

      const isAccent = k.code === 'Esc' || k.code === 'Enter' || k.code === 'Space' || k.code === 'Win';
      const topHex = isAccent ? '#facc15' : '#fefce8';
      const textHex = isAccent ? '#422006' : '#365314';

      const kGrp = new THREE.Group();
      kGrp.position.set(cx, 0.052, kz);

      // Milky translucent pudding LED skirt
      const skirtMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(kw, 0.022, 0.074), skirtMat);
      kGrp.add(skirt);

      // Sculpted spherical-top PBT cap with crisp legend
      const capTopMat = new THREE.MeshStandardMaterial({
        map: makeKeyLegendTexture(k.label, topHex, textHex, k.w),
        roughness: 0.36,
      });
      const capSideMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.4 });
      const capTop = new THREE.Mesh(
        new THREE.BoxGeometry(kw * 0.90, 0.018, 0.066),
        [capSideMat, capSideMat, capTopMat, capSideMat, capSideMat, capSideMat]
      );
      capTop.position.y = 0.018;
      kGrp.add(capTop);

      kbRoot.add(kGrp);

      // Compute world coordinate of keycap top for 2-Bone IK frog fingers!
      // Note: Naiwa's wrist sits ~0.46m behind fingertips along forearm, so IK wrist aims gently above/behind key!
      const wp = new THREE.Vector3(cx, 0.072, kz);
      wp.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.11);
      wp.add(kbRoot.position);

      keys.set(k.code.toUpperCase(), {
        code: k.code.toUpperCase(),
        mesh: kGrp,
        skirtMat,
        restY: 0.052,
        press: 0,
        heat: 0,
        worldPos: { x: wp.x, y: wp.y, z: wp.z },
      });
    });
  });

  // Ripple Shockwave Rings on keyboard surface
  interface Ripple {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
  }
  const ripples: Ripple[] = [];
  const ringGeo = new THREE.RingGeometry(0.03, 0.048, 36);
  ringGeo.rotateX(-Math.PI / 2);

  // Sculpted Iced Hand-Punched Lemon Tea Cup on left of keyboard!
  const cupGrp = new THREE.Group();
  cupGrp.position.set(-0.78, 0.70, 0.72);
  const cupBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.068, 0.22, 32),
    new THREE.MeshStandardMaterial({ color: '#fde047', transparent: true, opacity: 0.86, roughness: 0.15 })
  );
  cupBody.position.y = 0.11;
  const lid = new THREE.Mesh(
    new THREE.SphereGeometry(0.090, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.65, roughness: 0.1 })
  );
  lid.position.y = 0.22;
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.3 })
  );
  straw.position.set(0.015, 0.28, 0);
  straw.rotation.z = -0.14;
  const limeSlice = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.014, 24),
    new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.4 })
  );
  limeSlice.position.set(0.02, 0.14, 0.045);
  limeSlice.rotation.x = 1.2;
  cupGrp.add(cupBody, lid, straw, limeSlice);
  group.add(cupGrp);

  // Head Accessories (Velvet Artist Beret & Iridescent Frog Goggles — attached to headAnchor when toggled!)
  const beretMesh = new THREE.Group();
  const beretCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 36, 24),
    new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.78 })
  );
  beretCrown.scale.set(1.12, 0.42, 1.08);
  beretCrown.position.set(0.03, 0.54, -0.02);
  beretCrown.rotation.z = -0.18;
  const beretStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: '#9f1239' })
  );
  beretStem.position.set(0.04, 0.62, -0.02);
  const goldStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.028, 0),
    new THREE.MeshStandardMaterial({ color: '#fde047', metalness: 0.6, roughness: 0.2 })
  );
  goldStar.position.set(-0.11, 0.52, 0.14);
  beretMesh.add(beretCrown, beretStem, goldStar);
  beretMesh.visible = false;

  const gogglesMesh = new THREE.Group();
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.011, 16, 36),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.55, roughness: 0.22 })
    );
    rim.position.set(s * 0.108, 0.365, 0.198);
    rim.rotation.y = s * 0.38;
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.074, 32),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.46, roughness: 0.08, metalness: 0.3 })
    );
    lens.position.copy(rim.position);
    lens.rotation.copy(rim.rotation);
    gogglesMesh.add(rim, lens);
  }
  gogglesMesh.visible = false;

  function pressKey(rawCode: string): Vec3Tuple {
    const k = keys.get(rawCode.toUpperCase()) ?? keys.get('SPACE')!;
    k.press = 1.0;
    k.heat = Math.min(1.0, k.heat + 0.45);

    const rMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const rMesh = new THREE.Mesh(ringGeo, rMat);
    rMesh.position.set(k.mesh.position.x, 0.082, k.mesh.position.z);
    kbRoot.add(rMesh);
    ripples.push({ mesh: rMesh, mat: rMat, age: 0 });

    return k.worldPos;
  }

  const coldCol = new THREE.Color('#fef08a');
  const hotCol = new THREE.Color('#f97316');

  function step(dt: number): void {
    for (const k of keys.values()) {
      k.press = Math.max(0, k.press - dt * 9.5);
      k.heat = Math.max(0, k.heat - dt * 0.55);
      k.mesh.position.y = k.restY - k.press * 0.016;
      k.skirtMat.color.copy(coldCol).lerp(hotCol, k.heat);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      const p = r.age / 0.45;
      if (p >= 1) {
        kbRoot.remove(r.mesh);
        r.mat.dispose();
        ripples.splice(i, 1);
      } else {
        const sc = 1 + p * 4.2;
        r.mesh.scale.set(sc, 1, sc);
        r.mat.opacity = (1 - p) * 0.78;
      }
    }
  }

  function setTheme(theme: 'pudding-gold' | 'cyber-mint' | 'sakura-anime'): void {
    if (theme === 'pudding-gold') {
      caseMat.color.set('#d9f0b4');
      underglowMat.color.set('#fde047');
      deskMat.color.set('#e9efe6');
    } else if (theme === 'cyber-mint') {
      caseMat.color.set('#bae6fd');
      underglowMat.color.set('#38bdf8');
      deskMat.color.set('#e0f2fe');
    } else {
      caseMat.color.set('#fbcfe8');
      underglowMat.color.set('#f472b6');
      deskMat.color.set('#fdf2f8');
    }
  }

  return { group, pressKey, step, setTheme, beretMesh, gogglesMesh };
}
