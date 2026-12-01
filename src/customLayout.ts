import {
  LAYOUT_SCHEMA,
  deriveLayoutBounds,
  quantize,
  type KeySpec,
  type LayoutSpec,
} from './layoutSpec';

export { deriveLayoutBounds };
export type { KeySpec };
export type CustomLayoutV1 = LayoutSpec;

export const CUSTOM_LAYOUT_SCHEMA = LAYOUT_SCHEMA;
export const CUSTOM_LAYOUT_MAX_KEYS = 128;
export const CUSTOM_LAYOUT_MAX_LAYOUTS = 20;
export const CUSTOM_LAYOUT_MAX_FILE_BYTES = 1024 * 1024;
export const CUSTOM_LAYOUT_LABEL_MAX = 12;

const CUSTOM_ID_RE = /^u_[0-9a-f]{8}$/;
const BASE_ID_RE = /^[a-z0-9_]{1,24}$/;
const KEY_ID_RE = /^[a-z0-9_]{1,24}$/;
const ACCENTS: Record<string, true> = { orange: true, mod: true, normal: true };

/** Standard VKs plus numpad Enter and the macOS Fn / media aliases presets emit. */
export function isSupportedLayoutVk(vk: number): boolean {
  return (vk >= 0x01 && vk <= 0xfe) || vk === 0x10d || (vk >= 0x13f && vk <= 0x145);
}

export interface KeyboardLayoutsFileV1 {
  schema: typeof CUSTOM_LAYOUT_SCHEMA;
  layouts: CustomLayoutV1[];
}

export interface LayoutValidationResult {
  ok: boolean;
  layout: CustomLayoutV1 | null;
  errors: string[];
  warnings: string[];
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function countCodePoints(value: string): number {
  return Array.from(value).length;
}

/** Strips C0/C1 controls and bidi overrides; canvas/DOM text only, never HTML. */
export function sanitizeLayoutText(value: string, maxCodePoints: number): string {
  const cleaned = Array.from(value)
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return false;
      if (code === 0x200e || code === 0x200f || (code >= 0x202a && code <= 0x202e)) return false;
      return true;
    })
    .slice(0, maxCodePoints)
    .join('');
  return cleaned;
}

export function isValidCustomLayoutId(value: string): boolean {
  return CUSTOM_ID_RE.test(value);
}

export function newCustomLayoutId(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `u_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Fresh unsaved layout with no preset keys and no base; validation requires at least one key. */
export function createBlankLayout(): CustomLayoutV1 {
  return {
    schema: CUSTOM_LAYOUT_SCHEMA,
    id: newCustomLayoutId(),
    name: 'Custom layout',
    revision: 0,
    keys: [],
  };
}

/**
 * Stable content hash: names/revisions are excluded so renaming never rebuilds
 * meshes. Coordinates are integer 0.05U ticks and VKs are sorted, so the Rust
 * store can reproduce this exact byte stream for optimistic-concurrency checks.
 */
export function hashCustomLayout(layout: CustomLayoutV1): string {
  const tick = (value: number): number => Math.round(value * 20);
  const canonical = JSON.stringify({
    base: layout.base ?? '',
    id: layout.id,
    keys: layout.keys.map((key) => [
      key.id,
      key.label,
      key.bubble,
      tick(key.uStart),
      tick(key.rowY ?? key.row),
      tick(key.uWidth),
      tick(key.rowSpan ?? 1),
      key.accent ?? 'normal',
      [...key.vkCodes].sort((a, b) => a - b),
    ]),
    name: layout.name,
  });
  const bytes = new TextEncoder().encode(canonical);
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function overlaps(a: KeySpec, b: KeySpec): boolean {
  const ax0 = a.uStart;
  const ax1 = a.uStart + a.uWidth;
  const ay0 = a.rowY ?? a.row;
  const ay1 = ay0 + (a.rowSpan ?? 1);
  const bx0 = b.uStart;
  const bx1 = b.uStart + b.uWidth;
  const by0 = b.rowY ?? b.row;
  const by1 = by0 + (b.rowSpan ?? 1);
  const eps = 0.001;
  return ax0 < bx1 - eps && bx0 < ax1 - eps && ay0 < by1 - eps && by0 < ay1 - eps;
}

function readKeys(raw: unknown, errors: string[]): KeySpec[] {
  if (!Array.isArray(raw)) {
    errors.push('keys must be an array');
    return [];
  }
  if (raw.length < 1) errors.push('layout needs at least one key');
  if (raw.length > CUSTOM_LAYOUT_MAX_KEYS) {
    errors.push(`too many keys (max ${CUSTOM_LAYOUT_MAX_KEYS})`);
    return [];
  }

  const seenIds = new Map<string, number>();
  const seenVks = new Map<number, string>();
  const keys: KeySpec[] = [];

  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`key #${index + 1} is not an object`);
      return;
    }
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!KEY_ID_RE.test(id)) {
      errors.push(`key #${index + 1}: invalid id "${String(item.id ?? '')}"`);
      return;
    }
    if (id === '__proto__' || id === 'constructor' || id === 'prototype') {
      errors.push(`key "${id}": reserved id`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`key "${id}": duplicate id`);
      return;
    }

    const rowY = isFiniteNumber(item.rowY)
      ? item.rowY
      : isFiniteNumber(item.row)
        ? item.row
        : 0;
    const rowSpan = isFiniteNumber(item.rowSpan) ? item.rowSpan : 1;
    const uStart = isFiniteNumber(item.uStart) ? item.uStart : Number.NaN;
    const uWidth = isFiniteNumber(item.uWidth) ? item.uWidth : Number.NaN;

    if (
      !Number.isFinite(rowY) ||
      !Number.isFinite(rowSpan) ||
      !Number.isFinite(uStart) ||
      !Number.isFinite(uWidth)
    ) {
      errors.push(`key "${id}": coordinates must be finite numbers`);
      return;
    }

    const qStart = quantize(uStart);
    const qWidth = quantize(uWidth);
    const qRowY = quantize(rowY);
    const qRowSpan = quantize(rowSpan);

    if (qStart < 0 || qStart > 24) {
      errors.push(`key "${id}": uStart out of range`);
      return;
    }
    if (qRowY < 0 || qRowY > 8) {
      errors.push(`key "${id}": rowY out of range`);
      return;
    }
    if (qWidth < 0.25 || qWidth > 10) {
      errors.push(`key "${id}": width must be 0.25–10U`);
      return;
    }
    if (qRowSpan < 0.25 || qRowSpan > 4) {
      errors.push(`key "${id}": height must be 0.25–4U`);
      return;
    }
    if (qStart + qWidth > 24 + 0.001 || qRowY + qRowSpan > 8 + 0.001) {
      errors.push(`key "${id}": exceeds the 24×8U board`);
      return;
    }

    const accentRaw = item.accent;
    if (accentRaw !== undefined && accentRaw !== null && (typeof accentRaw !== 'string' || !ACCENTS[accentRaw])) {
      errors.push(`key "${id}": invalid accent`);
      return;
    }

    const vkRaw = Array.isArray(item.vkCodes) ? item.vkCodes : [];
    if (vkRaw.length > 8) {
      errors.push(`key "${id}": at most 8 VK aliases`);
      return;
    }
    const vkCodes: number[] = [];
    for (const vk of vkRaw) {
      if (!isFiniteNumber(vk) || !Number.isInteger(vk)) {
        errors.push(`key "${id}": VK must be an integer`);
        return;
      }
      if (!isSupportedLayoutVk(vk)) {
        errors.push(`key "${id}": unsupported VK 0x${vk.toString(16)}`);
        return;
      }
      if (vkCodes.includes(vk)) {
        errors.push(`key "${id}": duplicate VK 0x${vk.toString(16)}`);
        return;
      }
      const owner = seenVks.get(vk);
      if (owner !== undefined && owner !== id) {
        errors.push(`VK 0x${vk.toString(16)} is already bound to "${owner}"`);
        return;
      }
      vkCodes.push(vk);
    }

    const label = sanitizeLayoutText(
      typeof item.label === 'string' ? item.label : typeof item.id === 'string' ? item.id : '',
      CUSTOM_LAYOUT_LABEL_MAX,
    );
    const bubble = sanitizeLayoutText(
      typeof item.bubble === 'string' ? item.bubble : label || id,
      12,
    );

    const key: KeySpec = {
      id,
      label,
      bubble,
      row: Math.floor(qRowY + 0.001),
      rowY: qRowY,
      rowSpan: qRowSpan,
      uStart: qStart,
      uWidth: qWidth,
      vkCodes,
    };
    if (accentRaw === 'orange' || accentRaw === 'mod' || accentRaw === 'normal') {
      key.accent = accentRaw;
    }

    keys.push(key);
    seenIds.set(id, index);
    for (const vk of vkCodes) seenVks.set(vk, id);
  });

  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      if (overlaps(keys[i], keys[j])) {
        errors.push(`keys "${keys[i].id}" and "${keys[j].id}" overlap`);
      }
    }
  }

  return keys;
}

export function normalizeCustomLayout(raw: unknown): LayoutValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, layout: null, errors: ['layout must be an object'], warnings };
  }
  const item = raw as Record<string, unknown>;
  const schema = isFiniteNumber(item.schema) ? item.schema : CUSTOM_LAYOUT_SCHEMA;
  if (schema !== CUSTOM_LAYOUT_SCHEMA) {
    return { ok: false, layout: null, errors: [`unsupported schema ${String(schema)}`], warnings };
  }

  const id = typeof item.id === 'string' ? item.id.trim().toLowerCase() : '';
  if (!CUSTOM_ID_RE.test(id)) {
    errors.push('layout id must look like u_xxxxxxxx');
  }
  const name = sanitizeLayoutText(typeof item.name === 'string' ? item.name : 'Custom layout', 40);
  if (!name.trim()) errors.push('layout name is required');

  const revisionRaw = item.revision;
  const revision =
    isFiniteNumber(revisionRaw) && Number.isInteger(revisionRaw) && revisionRaw >= 0
      ? revisionRaw
      : 0;

  const baseRaw = typeof item.base === 'string' ? item.base.trim() : '';
  const base = BASE_ID_RE.test(baseRaw) ? baseRaw : undefined;

  const keys = readKeys(item.keys, errors);
  if (keys.length > 0) {
    const bounds = deriveLayoutBounds(keys);
    if (bounds.totalUnits > 24 + 0.001) errors.push('layout is wider than 24U');
    if (bounds.totalRows > 8 + 0.001) errors.push('layout is taller than 8 rows');
    if (bounds.totalUnits < 10) warnings.push('layout is narrower than 10U; stage will use 65% sizing');
    if (bounds.totalRows < 4) warnings.push('layout is shorter than 4 rows; stage will use 65% sizing');
  }

  if (errors.length > 0) {
    return { ok: false, layout: null, errors, warnings };
  }

  return {
    ok: true,
    layout: {
      schema: CUSTOM_LAYOUT_SCHEMA,
      id,
      name: name.trim() || 'Custom layout',
      revision,
      ...(base ? { base } : {}),
      keys,
    },
    errors,
    warnings,
  };
}

export function normalizeLayoutsFile(raw: unknown): {
  file: KeyboardLayoutsFileV1;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { file: { schema: CUSTOM_LAYOUT_SCHEMA, layouts: [] }, errors: ['file must be an object'], warnings };
  }
  const item = raw as Record<string, unknown>;
  if (item.schema !== CUSTOM_LAYOUT_SCHEMA) {
    return {
      file: { schema: CUSTOM_LAYOUT_SCHEMA, layouts: [] },
      errors: [`unsupported schema ${String(item.schema)}`],
      warnings,
    };
  }
  if (!Array.isArray(item.layouts)) {
    return { file: { schema: CUSTOM_LAYOUT_SCHEMA, layouts: [] }, errors: ['layouts must be an array'], warnings };
  }
  if (item.layouts.length > CUSTOM_LAYOUT_MAX_LAYOUTS) {
    errors.push(`at most ${CUSTOM_LAYOUT_MAX_LAYOUTS} custom layouts are supported`);
  }

  const layouts: CustomLayoutV1[] = [];
  const seen = new Set<string>();
  item.layouts.slice(0, CUSTOM_LAYOUT_MAX_LAYOUTS).forEach((entry, index) => {
    const result = normalizeCustomLayout(entry);
    if (!result.ok || !result.layout) {
      errors.push(`layout #${index + 1}: ${result.errors.join('; ')}`);
      return;
    }
    if (seen.has(result.layout.id)) {
      errors.push(`layout #${index + 1}: duplicate id ${result.layout.id}`);
      return;
    }
    seen.add(result.layout.id);
    layouts.push(result.layout);
    warnings.push(...result.warnings);
  });

  return { file: { schema: CUSTOM_LAYOUT_SCHEMA, layouts }, errors, warnings };
}

export function cloneKeySpec(key: KeySpec): KeySpec {
  return {
    ...key,
    vkCodes: [...key.vkCodes],
    ...(key.rowY !== undefined ? { rowY: key.rowY } : {}),
    ...(key.rowSpan !== undefined ? { rowSpan: key.rowSpan } : {}),
    ...(key.accent !== undefined ? { accent: key.accent } : {}),
  };
}
