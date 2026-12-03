import { normalizeSpeciesArchetype, type SpeciesArchetype } from './characterArchetypes.ts';

export const ACCESSORY_SLOTS = [
  'head_top',
  'eyes',
  'neck',
  'desk_left',
  'desk_right',
] as const;

export type AccessorySlotId = (typeof ACCESSORY_SLOTS)[number];

export const PRIMITIVE_KINDS = ['cylinder', 'sphere', 'box', 'cone', 'torus'] as const;
export type PrimitiveKind = (typeof PRIMITIVE_KINDS)[number];

export const MAX_ACCESSORY_PRIMITIVES = 24;

export interface AccessoryPrimitive {
  kind: PrimitiveKind;
  color: string;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale: [number, number, number];
  opacity?: number;
}

export interface AccessoryDef {
  id: string;
  name: string;
  slot: AccessorySlotId;
  builtin?: boolean;
  steam?: boolean;
  primitives: AccessoryPrimitive[];
}

export type EquippedAccessoriesMap = Record<AccessorySlotId, string | null>;

export function emptyEquippedAccessories(): EquippedAccessoriesMap {
  return {
    head_top: null,
    eyes: null,
    neck: null,
    desk_left: null,
    desk_right: null,
  };
}

export function isAccessorySlotId(raw: unknown): raw is AccessorySlotId {
  return typeof raw === 'string' && (ACCESSORY_SLOTS as readonly string[]).includes(raw.trim());
}

export function isCharacterBoundSlot(slot: AccessorySlotId): boolean {
  return slot === 'head_top' || slot === 'eyes' || slot === 'neck';
}

export function isDeskBoundSlot(slot: AccessorySlotId): boolean {
  return slot === 'desk_left' || slot === 'desk_right';
}

export function canEquipAccessoryInSlot(defSlot: AccessorySlotId, targetSlot: AccessorySlotId): boolean {
  if (defSlot === targetSlot) return true;
  return isDeskBoundSlot(defSlot) && isDeskBoundSlot(targetSlot);
}

function isValidCssColor(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return true;
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (!m || s.length > 48) return false;
  const isRgba = /^rgba\(/i.test(s);
  const parts = m[1].split(',').map((p) => p.trim());
  if (parts.length !== (isRgba ? 4 : 3)) return false;
  for (let i = 0; i < 3; i++) {
    if (!/^\d+$/.test(parts[i])) return false;
    const n = Number(parts[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return false;
  }
  if (isRgba) {
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(parts[3])) return false;
    const a = Number(parts[3]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return false;
  }
  return true;
}

function isVec3InRange(v: unknown, minVal: number, maxVal: number): v is [number, number, number] {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= minVal && n <= maxVal)
  );
}

export function sanitizeStudioId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned;
}

export function validateAccessoryDef(
  raw: unknown,
): { ok: true; value: AccessoryDef } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Accessory definition must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? sanitizeStudioId(obj.id) : '';
  if (!id) {
    return { ok: false, error: 'Accessory id must be a non-empty alphanumeric slug.' };
  }
  if (!isAccessorySlotId(obj.slot)) {
    return {
      ok: false,
      error: `Accessory slot must be one of ${ACCESSORY_SLOTS.join(', ')}.`,
    };
  }
  if (!Array.isArray(obj.primitives) || obj.primitives.length === 0) {
    return { ok: false, error: 'Accessory primitives must be a non-empty array.' };
  }
  if (obj.primitives.length > MAX_ACCESSORY_PRIMITIVES) {
    return {
      ok: false,
      error: `Accessory primitives count (${obj.primitives.length}) exceeds MAX_ACCESSORY_PRIMITIVES (${MAX_ACCESSORY_PRIMITIVES}).`,
    };
  }

  const primitives: AccessoryPrimitive[] = [];
  for (let i = 0; i < obj.primitives.length; i++) {
    const p = obj.primitives[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return { ok: false, error: `primitives[${i}] must be an object.` };
    }
    const po = p as Record<string, unknown>;
    if (typeof po.kind !== 'string' || !(PRIMITIVE_KINDS as readonly string[]).includes(po.kind)) {
      return { ok: false, error: `primitives[${i}].kind must be one of ${PRIMITIVE_KINDS.join(', ')}.` };
    }
    if (!isValidCssColor(po.color)) {
      return { ok: false, error: `primitives[${i}].color must be a valid #hex or rgb()/rgba() color.` };
    }
    if (!isVec3InRange(po.pos, -2.5, 2.5)) {
      return { ok: false, error: `primitives[${i}].pos must be [x,y,z] within -2.5..=2.5.` };
    }
    if (!isVec3InRange(po.scale, 0.005, 2.5)) {
      return { ok: false, error: `primitives[${i}].scale must be [sx,sy,sz] within 0.005..=2.5.` };
    }
    let rot: [number, number, number] | undefined;
    if (po.rot !== undefined) {
      if (!isVec3InRange(po.rot, -Math.PI * 2, Math.PI * 2)) {
        return { ok: false, error: `primitives[${i}].rot must be [rx,ry,rz] in radians.` };
      }
      rot = [po.rot[0], po.rot[1], po.rot[2]];
    }
    let opacity: number | undefined;
    if (po.opacity !== undefined) {
      if (typeof po.opacity !== 'number' || !Number.isFinite(po.opacity) || po.opacity < 0.05 || po.opacity > 1) {
        return { ok: false, error: `primitives[${i}].opacity must be within 0.05..=1.0.` };
      }
      opacity = po.opacity;
    }
    primitives.push({
      kind: po.kind as PrimitiveKind,
      color: po.color.trim(),
      pos: [po.pos[0], po.pos[1], po.pos[2]],
      rot,
      scale: [po.scale[0], po.scale[1], po.scale[2]],
      opacity,
    });
  }

  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 48)
      : id;

  return {
    ok: true,
    value: {
      id,
      name,
      slot: obj.slot,
      steam: Boolean(obj.steam),
      primitives,
    },
  };
}

export const BUILTIN_ACCESSORIES: readonly AccessoryDef[] = [
  // head_top (6)
  {
    id: 'top-hat',
    name: '绅士礼帽',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#1e2028', pos: [0, 0.02, 0], scale: [0.34, 0.03, 0.34] },
      { kind: 'cylinder', color: '#272a35', pos: [0, 0.16, 0], scale: [0.22, 0.26, 0.22] },
      { kind: 'cylinder', color: '#e11d48', pos: [0, 0.06, 0], scale: [0.228, 0.045, 0.228] },
    ],
  },
  {
    id: 'wizard-hat',
    name: '巫师帽',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#3b0764', pos: [0, 0.02, 0], scale: [0.38, 0.025, 0.38] },
      { kind: 'cone', color: '#581c87', pos: [0, 0.20, -0.02], rot: [-0.14, 0, 0.08], scale: [0.24, 0.36, 0.24] },
      { kind: 'torus', color: '#facc15', pos: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], scale: [0.21, 0.21, 0.06] },
    ],
  },
  {
    id: 'party-crown',
    name: '小皇冠',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#f59e0b', pos: [0, 0.06, 0], scale: [0.19, 0.10, 0.19] },
      { kind: 'cone', color: '#fbbf24', pos: [-0.10, 0.14, 0.06], scale: [0.055, 0.09, 0.055] },
      { kind: 'cone', color: '#fbbf24', pos: [0, 0.15, 0.10], scale: [0.06, 0.11, 0.06] },
      { kind: 'cone', color: '#fbbf24', pos: [0.10, 0.14, 0.06], scale: [0.055, 0.09, 0.055] },
      { kind: 'sphere', color: '#ef4444', pos: [0, 0.07, 0.19], scale: [0.032, 0.032, 0.02] },
    ],
  },
  {
    id: 'beret',
    name: '画家贝雷帽',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'sphere', color: '#be123c', pos: [0.05, 0.06, 0], rot: [0, 0, -0.18], scale: [0.30, 0.11, 0.28] },
      { kind: 'cylinder', color: '#881337', pos: [0, 0.015, 0], scale: [0.23, 0.03, 0.23] },
      { kind: 'cylinder', color: '#4c0519', pos: [0.06, 0.14, 0], scale: [0.02, 0.05, 0.02] },
    ],
  },
  {
    id: 'propeller-cap',
    name: '竹蜻蜓帽',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'sphere', color: '#2563eb', pos: [0, 0.04, 0], scale: [0.26, 0.13, 0.26] },
      { kind: 'box', color: '#facc15', pos: [0, 0.02, 0.22], scale: [0.22, 0.02, 0.14] },
      { kind: 'cylinder', color: '#94a3b8', pos: [0, 0.14, 0], scale: [0.02, 0.08, 0.02] },
      { kind: 'box', color: '#ef4444', pos: [0, 0.18, 0], scale: [0.28, 0.015, 0.04] },
    ],
  },
  {
    id: 'straw-hat',
    name: '草帽',
    slot: 'head_top',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#eab308', pos: [0, 0.02, 0], scale: [0.40, 0.022, 0.40] },
      { kind: 'cylinder', color: '#facc15', pos: [0, 0.09, 0], scale: [0.23, 0.13, 0.23] },
      { kind: 'cylinder', color: '#dc2626', pos: [0, 0.045, 0], scale: [0.236, 0.035, 0.236] },
    ],
  },

  // eyes (5)
  {
    id: 'round-glasses',
    name: '圆框眼镜',
    slot: 'eyes',
    builtin: true,
    primitives: [
      { kind: 'torus', color: '#d97706', pos: [-0.19, 0, 0.04], scale: [0.115, 0.115, 0.03] },
      { kind: 'torus', color: '#d97706', pos: [0.19, 0, 0.04], scale: [0.115, 0.115, 0.03] },
      { kind: 'box', color: '#d97706', pos: [0, 0.01, 0.04], scale: [0.14, 0.018, 0.018] },
    ],
  },
  {
    id: 'pixel-shades',
    name: '像素墨镜',
    slot: 'eyes',
    builtin: true,
    primitives: [
      { kind: 'box', color: '#0f172a', pos: [0, 0.03, 0.05], scale: [0.62, 0.045, 0.03] },
      { kind: 'box', color: '#111827', pos: [-0.18, -0.02, 0.05], scale: [0.20, 0.09, 0.03] },
      { kind: 'box', color: '#111827', pos: [0.18, -0.02, 0.05], scale: [0.20, 0.09, 0.03] },
      { kind: 'box', color: '#ffffff', pos: [-0.22, 0.0, 0.068], scale: [0.05, 0.025, 0.01] },
      { kind: 'box', color: '#ffffff', pos: [0.14, 0.0, 0.068], scale: [0.05, 0.025, 0.01] },
    ],
  },
  {
    id: 'cyber-visor',
    name: '赛博护目镜',
    slot: 'eyes',
    builtin: true,
    primitives: [
      { kind: 'box', color: '#06b6d4', pos: [0, 0.0, 0.055], scale: [0.64, 0.13, 0.04], opacity: 0.78 },
      { kind: 'box', color: '#334155', pos: [0, 0.075, 0.05], scale: [0.66, 0.025, 0.05] },
    ],
  },
  {
    id: 'monocle',
    name: '单片眼镜',
    slot: 'eyes',
    builtin: true,
    primitives: [
      { kind: 'torus', color: '#fbbf24', pos: [0.19, 0, 0.045], scale: [0.12, 0.12, 0.03] },
      { kind: 'cylinder', color: '#e0f2fe', pos: [0.19, 0, 0.042], rot: [Math.PI / 2, 0, 0], scale: [0.11, 0.01, 0.11], opacity: 0.42 },
      { kind: 'cylinder', color: '#fbbf24', pos: [0.29, -0.11, 0.04], scale: [0.008, 0.16, 0.008] },
    ],
  },
  {
    id: 'heart-glasses',
    name: '爱心眼镜',
    slot: 'eyes',
    builtin: true,
    primitives: [
      { kind: 'sphere', color: '#ec4899', pos: [-0.19, 0.0, 0.05], scale: [0.13, 0.11, 0.03], opacity: 0.88 },
      { kind: 'sphere', color: '#ec4899', pos: [0.19, 0.0, 0.05], scale: [0.13, 0.11, 0.03], opacity: 0.88 },
      { kind: 'box', color: '#f472b6', pos: [0, 0.01, 0.05], scale: [0.14, 0.02, 0.02] },
    ],
  },

  // neck (3)
  {
    id: 'bow-tie',
    name: '蝴蝶领结',
    slot: 'neck',
    builtin: true,
    primitives: [
      { kind: 'cone', color: '#e11d48', pos: [-0.09, 0, 0.06], rot: [0, 0, -Math.PI / 2], scale: [0.075, 0.14, 0.045] },
      { kind: 'cone', color: '#e11d48', pos: [0.09, 0, 0.06], rot: [0, 0, Math.PI / 2], scale: [0.075, 0.14, 0.045] },
      { kind: 'sphere', color: '#be123c', pos: [0, 0, 0.07], scale: [0.042, 0.042, 0.036] },
    ],
  },
  {
    id: 'cozy-scarf',
    name: '暖绒围巾',
    slot: 'neck',
    builtin: true,
    primitives: [
      { kind: 'torus', color: '#ea580c', pos: [0, 0.01, -0.04], rot: [Math.PI / 2, 0, 0], scale: [0.34, 0.32, 0.12] },
      { kind: 'box', color: '#f97316', pos: [0.12, -0.13, 0.22], rot: [0.15, 0, -0.12], scale: [0.10, 0.22, 0.045] },
    ],
  },
  {
    id: 'pearl-collar',
    name: '珍珠项圈',
    slot: 'neck',
    builtin: true,
    primitives: [
      { kind: 'sphere', color: '#fefce8', pos: [-0.18, 0.0, 0.18], scale: [0.036, 0.036, 0.036] },
      { kind: 'sphere', color: '#fefce8', pos: [-0.09, -0.01, 0.22], scale: [0.038, 0.038, 0.038] },
      { kind: 'sphere', color: '#fde047', pos: [0, -0.015, 0.24], scale: [0.046, 0.046, 0.046] },
      { kind: 'sphere', color: '#fefce8', pos: [0.09, -0.01, 0.22], scale: [0.038, 0.038, 0.038] },
      { kind: 'sphere', color: '#fefce8', pos: [0.18, 0.0, 0.18], scale: [0.036, 0.036, 0.036] },
    ],
  },

  // desk_left / desk_right (5)
  {
    id: 'coffee-mug',
    name: '冒热气咖啡杯',
    slot: 'desk_left',
    builtin: true,
    steam: true,
    primitives: [
      { kind: 'cylinder', color: '#f8fafc', pos: [0, 0.11, 0], scale: [0.11, 0.20, 0.11] },
      { kind: 'cylinder', color: '#451a03', pos: [0, 0.195, 0], scale: [0.096, 0.02, 0.096] },
      { kind: 'torus', color: '#f1f5f9', pos: [0.11, 0.11, 0], scale: [0.055, 0.07, 0.03] },
    ],
  },
  {
    id: 'boba-tea',
    name: '珍珠奶茶杯',
    slot: 'desk_right',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#fed7aa', pos: [0, 0.13, 0], scale: [0.105, 0.24, 0.105], opacity: 0.90 },
      { kind: 'sphere', color: '#f8fafc', pos: [0, 0.25, 0], scale: [0.105, 0.06, 0.105], opacity: 0.55 },
      { kind: 'cylinder', color: '#ec4899', pos: [0.02, 0.29, 0], rot: [0, 0, -0.14], scale: [0.018, 0.16, 0.018] },
      { kind: 'sphere', color: '#292524', pos: [-0.04, 0.04, 0.05], scale: [0.022, 0.022, 0.022] },
      { kind: 'sphere', color: '#292524', pos: [0.03, 0.04, 0.06], scale: [0.022, 0.022, 0.022] },
    ],
  },
  {
    id: 'succulent-plant',
    name: '多肉小盆栽',
    slot: 'desk_left',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#d97706', pos: [0, 0.07, 0], scale: [0.105, 0.13, 0.105] },
      { kind: 'sphere', color: '#16a34a', pos: [0, 0.16, 0], scale: [0.10, 0.07, 0.10] },
      { kind: 'sphere', color: '#22c55e', pos: [-0.05, 0.18, 0.03], scale: [0.055, 0.05, 0.055] },
      { kind: 'sphere', color: '#22c55e', pos: [0.05, 0.18, -0.02], scale: [0.055, 0.05, 0.055] },
    ],
  },
  {
    id: 'mini-bongo',
    name: '迷你邦戈鼓',
    slot: 'desk_right',
    builtin: true,
    primitives: [
      { kind: 'cylinder', color: '#b45309', pos: [-0.08, 0.085, 0], scale: [0.085, 0.16, 0.085] },
      { kind: 'cylinder', color: '#fef3c7', pos: [-0.08, 0.166, 0], scale: [0.088, 0.016, 0.088] },
      { kind: 'cylinder', color: '#92400e', pos: [0.08, 0.075, 0], scale: [0.070, 0.14, 0.070] },
      { kind: 'cylinder', color: '#fef3c7', pos: [0.08, 0.146, 0], scale: [0.073, 0.016, 0.073] },
      { kind: 'box', color: '#451a03', pos: [0, 0.08, 0], scale: [0.08, 0.04, 0.04] },
    ],
  },
  {
    id: 'rubber-duck',
    name: '小黄鸭',
    slot: 'desk_right',
    builtin: true,
    primitives: [
      { kind: 'sphere', color: '#facc15', pos: [0, 0.065, 0], scale: [0.10, 0.075, 0.12] },
      { kind: 'sphere', color: '#fde047', pos: [0, 0.145, 0.05], scale: [0.068, 0.068, 0.068] },
      { kind: 'cone', color: '#f97316', pos: [0, 0.14, 0.125], rot: [Math.PI / 2, 0, 0], scale: [0.032, 0.05, 0.022] },
    ],
  },
];

export function resolveAccessoryCatalog(customList?: readonly AccessoryDef[] | null): Map<string, AccessoryDef> {
  const map = new Map<string, AccessoryDef>();
  for (const item of BUILTIN_ACCESSORIES) {
    map.set(item.id, item);
  }
  if (Array.isArray(customList)) {
    for (const item of customList) {
      const check = validateAccessoryDef(item);
      if (check.ok) {
        map.set(check.value.id, { ...check.value, builtin: false });
      }
    }
  }
  return map;
}

export function normalizeEquippedAccessories(
  raw: unknown,
  catalog: ReadonlyMap<string, AccessoryDef> = resolveAccessoryCatalog(),
): EquippedAccessoriesMap {
  const out = emptyEquippedAccessories();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const obj = raw as Record<string, unknown>;
  for (const slot of ACCESSORY_SLOTS) {
    const val = obj[slot];
    if (typeof val === 'string' && val.trim()) {
      const id = sanitizeStudioId(val);
      const def = catalog.get(id);
      if (def && canEquipAccessoryInSlot(def.slot, slot)) {
        out[slot] = id;
      }
    }
  }
  if (out.desk_left && out.desk_right && out.desk_left === out.desk_right) {
    out.desk_right = null;
  }
  return out;
}

export function equipAccessoryInSlot(
  current: EquippedAccessoriesMap,
  slot: AccessorySlotId,
  accessoryId: string | null,
  catalog: ReadonlyMap<string, AccessoryDef> = resolveAccessoryCatalog(),
): { ok: true; value: EquippedAccessoriesMap } | { ok: false; error: string } {
  if (!isAccessorySlotId(slot)) {
    return { ok: false, error: `Invalid slot '${String(slot)}'.` };
  }
  const next: EquippedAccessoriesMap = { ...current };
  if (accessoryId === null || accessoryId.trim() === '' || accessoryId.trim().toLowerCase() === 'none') {
    next[slot] = null;
    return { ok: true, value: next };
  }
  const cleanId = sanitizeStudioId(accessoryId);
  const def = catalog.get(cleanId);
  if (!def) {
    return { ok: false, error: `Unknown accessory '${cleanId}'.` };
  }
  if (!canEquipAccessoryInSlot(def.slot, slot)) {
    return {
      ok: false,
      error: `Accessory '${cleanId}' belongs to slot '${def.slot}' and cannot be equipped in '${slot}'.`,
    };
  }
  if (isDeskBoundSlot(slot)) {
    const otherSlot: AccessorySlotId = slot === 'desk_left' ? 'desk_right' : 'desk_left';
    if (next[otherSlot] === cleanId) {
      next[otherSlot] = null;
    }
  }
  next[slot] = cleanId;
  return { ok: true, value: next };
}

export function resolveAccessoryAnchor3D(
  slot: AccessorySlotId,
  speciesRaw?: SpeciesArchetype | string | null,
): { pos: [number, number, number]; scale: number; deskBound: boolean } {
  const species = normalizeSpeciesArchetype(speciesRaw);
  switch (slot) {
    case 'head_top': {
      const y =
        species === 'frog'
          ? 0.56
          : species === 'robot'
            ? 0.50
            : species === 'bunny'
              ? 0.46
              : species === 'bear'
                ? 0.47
                : 0.45;
      const z = species === 'frog' ? -0.14 : 0.02;
      const scale = species === 'bear' ? 1.16 : species === 'frog' ? 1.04 : species === 'bunny' ? 0.94 : 1.0;
      return { pos: [0, y, z], scale, deskBound: false };
    }
    case 'eyes': {
      const y = species === 'frog' ? 0.43 : 0.02;
      const z = species === 'frog' ? 0.45 : species === 'bear' || species === 'shiba' ? 0.52 : 0.47;
      const scale = species === 'frog' ? 1.24 : species === 'bear' ? 1.10 : 1.0;
      return { pos: [0, y, z], scale, deskBound: false };
    }
    case 'neck': {
      const scale = species === 'penguin' || species === 'bear' || species === 'frog' ? 1.16 : 1.0;
      return { pos: [0, 0.94, 0.26], scale, deskBound: false };
    }
    case 'desk_left':
      return { pos: [-1.42, 0.015, 0.62], scale: 1.0, deskBound: true };
    case 'desk_right':
      return { pos: [1.48, 0.015, 0.68], scale: 1.0, deskBound: true };
  }
}

export function drawAccessory2D(
  ctx: CanvasRenderingContext2D,
  def: AccessoryDef,
  anchorX: number,
  anchorY: number,
  unitPx: number,
  elapsedSec = 0,
): void {
  ctx.save();
  ctx.translate(anchorX, anchorY);
  for (const prim of def.primitives) {
    ctx.save();
    const px = prim.pos[0] * unitPx;
    const py = -prim.pos[1] * unitPx;
    const sx = Math.max(1.5, prim.scale[0] * unitPx);
    const sy = Math.max(1.5, prim.scale[1] * unitPx);
    ctx.translate(px, py);
    if (prim.rot && prim.rot[2]) {
      ctx.rotate(-prim.rot[2]);
    }
    ctx.globalAlpha = prim.opacity ?? 1;
    ctx.fillStyle = prim.color;
    ctx.strokeStyle = prim.color;

    if (prim.kind === 'sphere') {
      ctx.beginPath();
      ctx.ellipse(0, 0, sx, sy, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (prim.kind === 'torus') {
      ctx.lineWidth = Math.max(2, Math.min(sx, sy) * 0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, sx, sy, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (prim.kind === 'cone') {
      ctx.beginPath();
      ctx.moveTo(0, -sy * 0.6);
      ctx.lineTo(sx, sy * 0.5);
      ctx.lineTo(-sx, sy * 0.5);
      ctx.closePath();
      ctx.fill();
    } else {
      const w = sx * 2;
      const h = sy;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, Math.min(6, w * 0.2, h * 0.3));
      ctx.fill();
    }
    ctx.restore();
  }

  if (def.steam) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const phase = elapsedSec * 2.4 + i * 1.1;
      const drift = Math.sin(phase) * 3.5;
      const baseTop = -0.24 * unitPx;
      ctx.beginPath();
      ctx.moveTo(i * 6, baseTop);
      ctx.quadraticCurveTo(i * 6 + drift, baseTop - 8, i * 6 - drift * 0.6, baseTop - 16);
      ctx.stroke();
    }
  }
  ctx.restore();
}
