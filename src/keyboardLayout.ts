import { getSceneMetrics, type SceneMetrics } from './layoutMetrics';
import { hashCustomLayout, type CustomLayoutV1 } from './customLayout';
import { PRESET_LAYOUTS, isPresetLayoutId, type PresetLayoutId } from './builtinLayouts';
import {
  deriveLayoutBounds,
  VK_NUMPAD_ENTER,
  type BuiltinLayoutSpec,
  type KeySpec,
  type LayoutSpec,
} from './layoutSpec';

export { VK_NUMPAD_ENTER };
export { isPresetLayoutId };
export type { KeySpec, LayoutSpec, PresetLayoutId };

export type KeyboardLayoutId = PresetLayoutId | (string & {});

export function isKeyboardLayoutId(raw: unknown): raw is KeyboardLayoutId {
  return typeof raw === 'string' && (isPresetLayoutId(raw) || /^u_[0-9a-f]{8}$/.test(raw));
}

export function normalizeKeyboardLayout(raw: unknown): KeyboardLayoutId {
  return isKeyboardLayoutId(raw) ? raw : '65';
}

export interface KeyboardLayoutDef {
  /** Effective cache identity: `65`/`98`/`108`/`macbook`, or `u_xxxxxxxx@hash`. */
  id: string;
  /** Settings-level id: a preset id or `u_xxxxxxxx`. */
  baseId: string;
  name: string;
  revision: number;
  totalUnits: number;
  totalRows: number;
  keys: KeySpec[];
  metrics: SceneMetrics;
  vkLookup: Map<number, KeySpec>;
  /** Built-in layouts own the preset chrome; user layouts render literal keys. */
  builtin: boolean;
  /** Keycap family; only MacBook differs today. */
  keycaps: 'sculpted' | 'macbook';
  /** Maps F13-F24 onto the number row for the compact preset. */
  highFKeyFallback: boolean;
}

/**
 * One construction path for every layout. Bounds always come from the key
 * table; only trusted built-in specs may attach stage/keycap overrides.
 */
function buildLayoutDef(spec: LayoutSpec, effectiveId: string, builtin: boolean): KeyboardLayoutDef {
  const bounds = deriveLayoutBounds(spec.keys);
  const preset = builtin ? (spec as BuiltinLayoutSpec) : undefined;
  const vkLookup = new Map<number, KeySpec>();
  for (const key of spec.keys) {
    for (const vk of key.vkCodes) vkLookup.set(vk, key);
  }
  return {
    id: effectiveId,
    baseId: spec.id,
    name: spec.name,
    revision: spec.revision,
    totalUnits: bounds.totalUnits,
    totalRows: bounds.totalRows,
    keys: spec.keys,
    metrics: getSceneMetrics(bounds.totalUnits, bounds.totalRows, preset?.stage),
    vkLookup,
    builtin,
    keycaps: preset?.keycaps ?? 'sculpted',
    highFKeyFallback: preset?.highFKeyFallback ?? false,
  };
}

export const KEYBOARD_LAYOUTS: Record<PresetLayoutId, KeyboardLayoutDef> = {
  '65': buildLayoutDef(PRESET_LAYOUTS['65'], '65', true),
  '98': buildLayoutDef(PRESET_LAYOUTS['98'], '98', true),
  '108': buildLayoutDef(PRESET_LAYOUTS['108'], '108', true),
  macbook: buildLayoutDef(PRESET_LAYOUTS.macbook, 'macbook', true),
};

const layoutRegistry = new Map<string, KeyboardLayoutDef>();
const layoutKeyByBaseId = new Map<string, string>();
const warnedUnknownLayoutIds = new Set<string>();

function registerLayout(def: KeyboardLayoutDef): void {
  const previous = layoutKeyByBaseId.get(def.baseId);
  if (previous && previous !== def.id) layoutRegistry.delete(previous);
  layoutRegistry.set(def.id, def);
  layoutKeyByBaseId.set(def.baseId, def.id);
}

for (const preset of Object.values(KEYBOARD_LAYOUTS)) registerLayout(preset);

/**
 * Registers (or replaces) a custom layout and returns its effective cache identity.
 * The identity embeds a content hash so engines/atlases rebuild when keys change,
 * even if the layout keeps the same settings-level id.
 */
export function registerCustomLayout(layout: CustomLayoutV1): KeyboardLayoutDef {
  const def = buildLayoutDef(
    layout,
    `${layout.id}@${hashCustomLayout(layout)}`,
    false,
  );
  registerLayout(def);
  return def;
}

export function unregisterCustomLayout(baseId: string): void {
  const key = layoutKeyByBaseId.get(baseId);
  if (key) layoutRegistry.delete(key);
  layoutKeyByBaseId.delete(baseId);
}

/** Maps a settings-level id (preset or custom base id) to its effective registered key. */
export function resolveLayoutKey(layoutId: KeyboardLayoutId | null | undefined): string {
  const raw = typeof layoutId === 'string' ? layoutId.trim() : '';
  if (!raw) return '65';
  if (layoutRegistry.has(raw)) return raw;
  const mapped = layoutKeyByBaseId.get(raw);
  if (mapped) return mapped;
  if (!warnedUnknownLayoutIds.has(raw)) {
    warnedUnknownLayoutIds.add(raw);
    console.warn(`[kurocat] unknown keyboard layout "${raw}", falling back to 65%`);
  }
  return '65';
}

export function getPresetLayout(layoutId: PresetLayoutId): KeyboardLayoutDef {
  return KEYBOARD_LAYOUTS[layoutId] ?? KEYBOARD_LAYOUTS['65'];
}

export function getKeyboardLayout(layoutId: KeyboardLayoutId = '65'): KeyboardLayoutDef {
  return layoutRegistry.get(resolveLayoutKey(layoutId)) ?? KEYBOARD_LAYOUTS['65'];
}

export function getRegisteredCustomLayouts(): KeyboardLayoutDef[] {
  const seenBase = new Set<string>();
  const result: KeyboardLayoutDef[] = [];
  for (const def of layoutRegistry.values()) {
    if (def.builtin || seenBase.has(def.baseId)) continue;
    seenBase.add(def.baseId);
    result.push(def);
  }
  return result;
}

export function resolveKeyByVk(vk: number, layoutId: KeyboardLayoutId = '65'): KeySpec | null {
  const layout = getKeyboardLayout(layoutId);
  const direct = layout.vkLookup.get(vk);
  if (direct) return direct;
  if (layout.highFKeyFallback && vk >= 0x70 && vk <= 0x87) {
    const idx = Math.min(12, Math.max(1, vk - 0x6f));
    return PRESET_LAYOUTS['65'].keys[idx] ?? PRESET_LAYOUTS['65'].keys[0];
  }
  return null;
}

export function formatBubbleForVk(vk: number, fallbackSpec: KeySpec | null): string {
  if (fallbackSpec?.bubble) return fallbackSpec.bubble;
  if (vk >= 0x70 && vk <= 0x7b) {
    return `F${vk - 0x6f}`;
  }
  if (vk === VK_NUMPAD_ENTER) return 'Num↵';
  if (vk === 0xc0) return '`';
  if (vk === 0x2e) return 'Del';
  if (vk === 0x24) return 'Home';
  if (vk === 0x23) return 'End';
  if (vk === 0x21) return 'PgUp';
  if (vk === 0x22) return 'PgDn';
  return '';
}
