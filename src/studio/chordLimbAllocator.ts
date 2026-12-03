// Multi-Key Chord N-Key Rollover (NKRO) Limb & Frog-Tongue Allocator (V5.7 Strict 5-Lane Edition)
export type LimbEffectorId = 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot' | 'tongue';

export interface Vec3Plain {
  x: number;
  y: number;
  z: number;
}

export interface ChordKeyTarget {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  pressedAt: number;
  isModifier?: boolean;
}

export interface AssignedKeyBinding {
  keyId: string;
  label: string;
  effector: LimbEffectorId | 'shockwave';
  target: Vec3Plain;
}

export interface ChordAssignmentResult {
  bindings: AssignedKeyBinding[];
  byEffector: Partial<Record<LimbEffectorId, ChordKeyTarget>>;
  activeHandCount: number;
  activeFootCount: number;
  tongueActive: boolean;
  shockwaveOverflowCount: number;
}

interface EffectorSpec {
  id: LimbEffectorId;
  laneOrder: number; // 0=rightHand(-X outer), 1=rightFoot(-X inner), 2=tongue(center), 3=leftFoot(+X inner), 4=leftHand(+X outer)
  homeX: number;
  homeZ: number;
  rootX: number;
  rootZ: number;
  rolePenalty: number;
  depthBiasZ: number;
}

const EFFECTOR_SPECS: readonly EffectorSpec[] = [
  { id: 'rightHand', laneOrder: 0, homeX: -0.38, homeZ: 0.94, rootX: -0.30, rootZ: 0.14, rolePenalty: 0.0,  depthBiasZ:  1.65 },
  { id: 'rightFoot', laneOrder: 1, homeX: -0.20, homeZ: 0.64, rootX: -0.22, rootZ: 0.16, rolePenalty: 1.35, depthBiasZ: -2.20 },
  { id: 'tongue',    laneOrder: 2, homeX:  0.00, homeZ: 0.92, rootX:  0.00, rootZ: 0.26, rolePenalty: 3.40, depthBiasZ:  1.10 },
  { id: 'leftFoot',  laneOrder: 3, homeX:  0.20, homeZ: 0.64, rootX:  0.22, rootZ: 0.16, rolePenalty: 1.35, depthBiasZ: -2.20 },
  { id: 'leftHand',  laneOrder: 4, homeX:  0.38, homeZ: 0.94, rootX:  0.30, rootZ: 0.14, rolePenalty: 0.0,  depthBiasZ:  1.65 },
];

function ccw2D(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

export function segmentsProperlyIntersect2D(
  ax: number, az: number, bx: number, bz: number,
  cx: number, cz: number, dx: number, dz: number
): boolean {
  const d1 = ccw2D(ax, az, bx, bz, cx, cz);
  const d2 = ccw2D(ax, az, bx, bz, dx, dz);
  const d3 = ccw2D(cx, cz, dx, dz, ax, az);
  const d4 = ccw2D(cx, cz, dx, dz, bx, bz);
  return ((d1 > 1e-5 && d2 < -1e-5) || (d1 < -1e-5 && d2 > 1e-5)) &&
         ((d3 > 1e-5 && d4 < -1e-5) || (d3 < -1e-5 && d4 > 1e-5));
}

function pairCrossingCost(
  specA: EffectorSpec, keyA: ChordKeyTarget,
  specB: EffectorSpec, keyB: ChordKeyTarget
): number {
  let penalty = 0;

  // Enforce strict 5-lane X ordering: laneOrder(L) < laneOrder(R) => key(L).x <= key(R).x!
  // Only allow a tiny 0.065m tolerance for same-side hand+foot stacked vertically on left/right border modifiers (e.g. Ctrl + Shift).
  const [lowSpec, lowKey, highSpec, highKey] =
    specA.laneOrder < specB.laneOrder ? [specA, keyA, specB, keyB] : [specB, keyB, specA, keyA];

  const sameSideHandFoot =
    (lowSpec.id === 'rightHand' && highSpec.id === 'rightFoot') ||
    (lowSpec.id === 'leftFoot' && highSpec.id === 'leftHand');

  const xTol = sameSideHandFoot ? 0.065 : 0.010;
  if (lowKey.x > highKey.x + xTol) {
    penalty += 65.0 + (lowKey.x - highKey.x) * 45.0;
  }

  // On same-side hand+foot, foot must never step further toward camera (larger Z) than hand when laterally close
  if (sameSideHandFoot) {
    const handKey = lowSpec.id === 'rightHand' ? lowKey : highKey;
    const footKey = lowSpec.id === 'rightHand' ? highKey : lowKey;
    if (handKey.z < footKey.z - 0.02 && Math.abs(handKey.x - footKey.x) < 0.24) {
      penalty += 32.0 + (footKey.z - handKey.z) * 28.0;
    }
  }

  if (
    specA.id !== 'tongue' &&
    specB.id !== 'tongue' &&
    !sameSideHandFoot &&
    segmentsProperlyIntersect2D(
      specA.rootX, specA.rootZ, keyA.x, keyA.z,
      specB.rootX, specB.rootZ, keyB.x, keyB.z
    )
  ) {
    penalty += 20.0;
  }

  return penalty;
}

export function solveChordLimbAssignment(
  heldKeys: readonly ChordKeyTarget[],
  opts?: {
    mousingActive?: boolean;
    prevAssignment?: ReadonlyMap<string, LimbEffectorId>;
  }
): ChordAssignmentResult {
  if (heldKeys.length === 0) {
    return {
      bindings: [],
      byEffector: {},
      activeHandCount: 0,
      activeFootCount: 0,
      tongueActive: false,
      shockwaveOverflowCount: 0,
    };
  }

  const mousing = Boolean(opts?.mousingActive);
  const prev = opts?.prevAssignment;

  const limbSpecs = EFFECTOR_SPECS.filter(
    (s) => s.id !== 'tongue' && !(mousing && s.id === 'rightHand')
  );
  const availableSpecs =
    heldKeys.length > limbSpecs.length
      ? EFFECTOR_SPECS.filter((s) => !(mousing && s.id === 'rightHand'))
      : limbSpecs;
  const maxEffectors = availableSpecs.length;

  let activePool: ChordKeyTarget[];
  let overflowPool: ChordKeyTarget[] = [];
  if (heldKeys.length <= maxEffectors) {
    activePool = [...heldKeys];
  } else {
    const sorted = [...heldKeys].sort((a, b) => {
      const modDiff = (b.isModifier ? 1 : 0) - (a.isModifier ? 1 : 0);
      if (modDiff !== 0) return modDiff;
      return b.pressedAt - a.pressedAt;
    });
    activePool = sorted.slice(0, maxEffectors);
    const chosenIds = new Set(activePool.map((k) => k.id));
    overflowPool = heldKeys.filter((k) => !chosenIds.has(k.id));
  }

  const k = activePool.length;
  const m = availableSpecs.length;
  const used = new Uint8Array(m);
  const curPerm = new Int32Array(k);
  const bestPerm = new Int32Array(k);
  let bestCost = Number.POSITIVE_INFINITY;

  const meanZ = activePool.reduce((acc, item) => acc + item.z, 0) / Math.max(1, activePool.length);

  const singleKeyCost = (spec: EffectorSpec, key: ChordKeyTarget): number => {
    const dist = Math.hypot(key.x - spec.homeX, key.z - spec.homeZ);
    const zCentered = key.z - meanZ;
    const depthTerm = -spec.depthBiasZ * zCentered;

    let laneGuidance = 0;
    if (spec.id === 'tongue') {
      laneGuidance = Math.abs(key.x) * 8.0;
    } else if ((spec.id === 'rightHand' || spec.id === 'rightFoot') && key.x > 0.14) {
      laneGuidance = (key.x - 0.14) * (spec.id === 'rightFoot' ? 6.5 : 3.0);
    } else if ((spec.id === 'leftHand' || spec.id === 'leftFoot') && key.x < -0.14) {
      laneGuidance = (-0.14 - key.x) * (spec.id === 'leftFoot' ? 6.5 : 3.0);
    }

    const hystBonus = prev?.get(key.id) === spec.id ? -0.24 : 0.0;
    return dist * 1.15 + spec.rolePenalty + depthTerm + laneGuidance + hystBonus;
  };

  const dfs = (depth: number, runningCost: number): void => {
    if (runningCost >= bestCost) return;
    if (depth === k) {
      bestCost = runningCost;
      bestPerm.set(curPerm);
      return;
    }
    const key = activePool[depth];
    for (let i = 0; i < m; i++) {
      if (used[i]) continue;
      const spec = availableSpecs[i];
      let stepCost = singleKeyCost(spec, key);
      for (let prevIdx = 0; prevIdx < depth; prevIdx++) {
        stepCost += pairCrossingCost(availableSpecs[curPerm[prevIdx]], activePool[prevIdx], spec, key);
      }
      const nextCost = runningCost + stepCost;
      if (nextCost < bestCost) {
        used[i] = 1;
        curPerm[depth] = i;
        dfs(depth + 1, nextCost);
        used[i] = 0;
      }
    }
  };

  dfs(0, 0);

  const byEffector: Partial<Record<LimbEffectorId, ChordKeyTarget>> = {};
  const effectorByKeyId = new Map<string, LimbEffectorId>();
  let activeHandCount = 0;
  let activeFootCount = 0;
  let tongueActive = false;

  for (let d = 0; d < k; d++) {
    const spec = availableSpecs[bestPerm[d]];
    const key = activePool[d];
    byEffector[spec.id] = key;
    effectorByKeyId.set(key.id, spec.id);
    if (spec.id === 'leftHand' || spec.id === 'rightHand') activeHandCount++;
    else if (spec.id === 'leftFoot' || spec.id === 'rightFoot') activeFootCount++;
    else if (spec.id === 'tongue') tongueActive = true;
  }

  const bindings: AssignedKeyBinding[] = heldKeys.map((key) => {
    const eff = effectorByKeyId.get(key.id) ?? 'shockwave';
    return {
      keyId: key.id,
      label: key.label,
      effector: eff,
      target: { x: key.x, y: key.y, z: key.z },
    };
  });

  return {
    bindings,
    byEffector,
    activeHandCount,
    activeFootCount,
    tongueActive,
    shockwaveOverflowCount: overflowPool.length,
  };
}

export function evalCrossLeggedFootBezier(
  v0: Vec3Plain,
  v3: Vec3Plain,
  sideSign: -1 | 1,
  u: number
): Vec3Plain {
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  const v1: Vec3Plain = {
    x: sideSign * 0.34,
    y: Math.max(v0.y, v3.y) + 0.12,
    z: v0.z + 0.06,
  };
  const v2: Vec3Plain = {
    x: v3.x + sideSign * 0.03,
    y: v3.y + 0.09,
    z: v3.z - 0.04,
  };
  const m = 1 - t;
  const m2 = m * m;
  const t2 = t * t;
  return {
    x: m2 * m * v0.x + 3 * m2 * t * v1.x + 3 * m * t2 * v2.x + t2 * t * v3.x,
    y: m2 * m * v0.y + 3 * m2 * t * v1.y + 3 * m * t2 * v2.y + t2 * t * v3.y,
    z: m2 * m * v0.z + 3 * m2 * t * v1.z + 3 * m * t2 * v2.z + t2 * t * v3.z,
  };
}

export function getEffectorBadgeMeta(effector: LimbEffectorId | 'shockwave'): {
  shortZh: string;
  pillBg: string;
  pillFg: string;
} {
  switch (effector) {
    case 'leftHand':
      return { shortZh: '左手', pillBg: '#f59e0b', pillFg: '#1c1204' };
    case 'rightHand':
      return { shortZh: '右手', pillBg: '#fbbf24', pillFg: '#1c1204' };
    case 'leftFoot':
      return { shortZh: '左脚', pillBg: '#65a30d', pillFg: '#f7fee7' };
    case 'rightFoot':
      return { shortZh: '右脚', pillBg: '#4d7c0f', pillFg: '#f7fee7' };
    case 'tongue':
      return { shortZh: '蛙舌!', pillBg: '#e11d48', pillFg: '#fff1f2' };
    default:
      return { shortZh: '连携', pillBg: '#6366f1', pillFg: '#eef2ff' };
  }
}

export function computeAnsi65KeyWorldHitPos(
  row: number,
  uStart: number,
  uWidth: number,
  orientation: 'cat' | 'user' = 'cat',
  kbPosY = 0.038,
  kbPosZ = 0.92,
  unit = 0.102,
  totalCols = 16.0
): Vec3Plain {
  const rot180 = orientation === 'cat';
  const rotX = rot180 ? -0.042 : 0.082;
  const uCenter = uStart + uWidth * 0.5;
  const rCenter = row + 0.5;
  const halfCols = totalCols * 0.5;
  const lx = rot180 ? (halfCols - uCenter) * unit : (uCenter - halfCols) * unit;
  const ly = 0.038 + 0.038 * 0.5;
  const lz = rot180 ? (2.5 - rCenter) * unit : (rCenter - 2.5) * unit;
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  return {
    x: lx,
    y: kbPosY + ly * cosX - lz * sinX,
    z: kbPosZ + ly * sinX + lz * cosX,
  };
}
