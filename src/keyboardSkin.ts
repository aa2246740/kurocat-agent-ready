import { macbookFinishes } from './macbookFinish';

export type KeyboardSkinPreset =
  | 'auto'
  | 'mechanical'
  | 'macbookBlack'
  | 'macbookWhite'
  | 'custom';

export interface KeyboardSkinCustom {
  /** Keycap top colour. */
  keycap: string;
  /** Modifier keycap top colour. */
  modifier: string;
  /** Accent (orange) keycap top colour. */
  accent: string;
  /** Legend / printed character colour. */
  legend: string;
  /** Visible keybed between keycaps. */
  plate: string;
  /** Keyboard chassis / outer shell (custom case body). */
  shell: string;
  /** Custom case bezel; omitted means derive it from `shell`. */
  bezel?: string;
}

export type KeyboardCasePreset =
  | 'follow'
  | 'graphite'
  | 'silver'
  | 'midnight'
  | 'sakura'
  | 'custom';

export interface KeyboardSkinSettings {
  preset: KeyboardSkinPreset;
  custom: KeyboardSkinCustom;
  /** Independent case finish; `follow` keeps the keycap preset's case. */
  casePreset: KeyboardCasePreset;
  /** MacBook silver finish used by `auto`; explicit macbook presets ignore it. */
  whiteKeyboard: boolean;
  /** Per-key top-colour overrides keyed by KeySpec.id. */
  keyOverrides: Record<string, string>;
  /** Keycap height multiplier, 0.6..1.6. */
  keycapHeight: number;
}

export interface KeyboardSkinPatch {
  preset?: KeyboardSkinPreset;
  casePreset?: KeyboardCasePreset;
  whiteKeyboard?: boolean;
  keycapHeight?: number;
  /** `null` clears an override. */
  keyOverrides?: Record<string, string | null> | null;
  custom?: Omit<Partial<KeyboardSkinCustom>, 'bezel'> & { bezel?: string | null };
}

export const KEYBOARD_SKIN_CUSTOM_KEYS = [
  'keycap',
  'modifier',
  'accent',
  'legend',
  'plate',
  'shell',
] as const;

export const KEYBOARD_CASE_PRESETS = [
  'follow',
  'graphite',
  'silver',
  'midnight',
  'sakura',
  'custom',
] as const;

const KEY_ID_RE = /^[a-z0-9_]{1,24}$/;
const MAX_KEY_OVERRIDES = 256;
export const MIN_KEYCAP_HEIGHT = 0.6;
export const MAX_KEYCAP_HEIGHT = 1.6;

export function normalizeKeyId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim().toLowerCase();
  if (
    id === '__proto__' ||
    id === 'constructor' ||
    id === 'prototype' ||
    !KEY_ID_RE.test(id)
  ) {
    return null;
  }
  return id;
}

export function normalizeKeycapHeight(raw: unknown, fallback = 1): number {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  return Math.round(Math.max(MIN_KEYCAP_HEIGHT, Math.min(MAX_KEYCAP_HEIGHT, value)) * 100) / 100;
}

export function isKeyboardCasePreset(raw: unknown): raw is KeyboardCasePreset {
  return (
    raw === 'follow' ||
    raw === 'graphite' ||
    raw === 'silver' ||
    raw === 'midnight' ||
    raw === 'sakura' ||
    raw === 'custom'
  );
}

function normalizeKeyOverrides(raw: unknown): Record<string, string> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const overrides: Record<string, string> = {};
  let count = 0;
  for (const key of Object.keys(source)) {
    if (count >= MAX_KEY_OVERRIDES) break;
    const id = normalizeKeyId(key);
    const hex = normalizeHexColor(source[key], '');
    if (!id || !hex) continue;
    overrides[id] = hex;
    count++;
  }
  return overrides;
}

export type KeyAccent = 'base' | 'mod' | 'orange';

/** Palette slice used by the 3D renderer, kept separate so presets stay pixel-compatible. */
export interface KeyboardTheme3D {
  keyTop: string;
  keyTopMod: string;
  keyTopAccent: string;
  keySide: string;
  keySideMod: string;
  keySideAccent: string;
  ink: string;
  accentInk: string;
  plate: string;
  base: string;
  bezel: string;
}

/** Fully resolved palette shared by the 2D and 3D renderers. */
export interface KeyboardTheme {
  /** Stable board cache identity for every resolved colour/geometry value. */
  signature: string;
  /** Keycap-only identity for the 3D texture atlas. */
  atlasSignature: string;
  keyOverrides: Record<string, string>;
  keycapHeight: number;
  keyTop: string;
  keyTopMod: string;
  keyTopAccent: string;
  keySide: string;
  keySideMod: string;
  keySideAccent: string;
  ink: string;
  accentInk: string;
  plate2d: string;
  chassis2d: string;
  threeD: KeyboardTheme3D;
  /** Bake the anodized-aluminium highlight into the 3D chassis. */
  metallic: boolean;
  /** Draw a subtle 2D chassis highlight for explicit metallic case skins. */
  metallic2d: boolean;
  /** Optional 2D bezel ring; null keeps the legacy flat chassis. */
  bezel2d: string | null;
}

const MAC_MODIFIER_IDS: Record<string, true> = {
  fn: true,
  lctrl: true,
  loption: true,
  lcommand: true,
  rcommand: true,
  roption: true,
  lshift: true,
  rshift: true,
  caps: true,
  tab: true,
  bs: true,
  touchid: true,
  up: true,
  down: true,
  left: true,
  right: true,
};

/**
 * The built-in MacBook table carries no accent tags, so classify its modifier
 * block here (Esc is the accent key) while sculpted layouts keep their own tags.
 */
export function resolveKeyAccent(
  spec: { id: string; accent?: 'normal' | 'mod' | 'orange' },
  macbook: boolean,
): KeyAccent {
  if (spec.accent === 'orange' || spec.accent === 'mod') return spec.accent;
  if (!macbook) return 'base';
  if (spec.id === 'esc') return 'orange';
  return MAC_MODIFIER_IDS[spec.id] ? 'mod' : 'base';
}

export interface KeyPaint {
  top: string;
  side: string;
  ink: string;
}

/** Base (unpressed) keycap colours, shared by the 2D and 3D renderers. */
export function resolveKeyPaint(
  theme: KeyboardTheme,
  spec: { id: string; accent?: 'normal' | 'mod' | 'orange' },
  macbook: boolean,
  threeD = false,
): KeyPaint {
  const override = theme.keyOverrides[spec.id];
  if (override) {
    return { top: override, side: shadeHex(override, -0.18), ink: contrastInk(override) };
  }
  const accent = resolveKeyAccent(spec, macbook);
  const palette = threeD ? theme.threeD : theme;
  return {
    top:
      accent === 'orange'
        ? palette.keyTopAccent
        : accent === 'mod'
          ? palette.keyTopMod
          : palette.keyTop,
    side:
      accent === 'orange'
        ? palette.keySideAccent
        : accent === 'mod'
          ? palette.keySideMod
          : palette.keySide,
    ink: accent === 'orange' ? palette.accentInk : palette.ink,
  };
}

export const DEFAULT_KEYBOARD_SKIN_CUSTOM: KeyboardSkinCustom = {
  keycap: '#f8f8f5',
  modifier: '#efefeb',
  accent: '#f4a524',
  legend: '#2c2f36',
  plate: '#d4d6d1',
  shell: '#24262c',
};

export const DEFAULT_KEYBOARD_SKIN: KeyboardSkinSettings = {
  preset: 'auto',
  custom: { ...DEFAULT_KEYBOARD_SKIN_CUSTOM },
  casePreset: 'follow',
  whiteKeyboard: false,
  keyOverrides: {},
  keycapHeight: 1,
};

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function isHexColor(raw: unknown): raw is string {
  return typeof raw === 'string' && HEX_RE.test(raw.trim());
}

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const value = raw.trim();
  if (HEX_RE.test(value)) return value.toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(value)) return `#${value.toLowerCase()}`;
  return fallback;
}

export function isKeyboardSkinPreset(raw: unknown): raw is KeyboardSkinPreset {
  return (
    raw === 'auto' ||
    raw === 'mechanical' ||
    raw === 'macbookBlack' ||
    raw === 'macbookWhite' ||
    raw === 'custom'
  );
}

/** Merges a field-level editor/MCP patch onto the current palette. */
export function mergeKeyboardSkinPatch(
  raw: unknown,
  patch: KeyboardSkinPatch,
): KeyboardSkinSettings {
  const base = normalizeKeyboardSkin(raw);
  if (patch.keyOverrides !== undefined) {
    if (patch.keyOverrides === null) {
      base.keyOverrides = {};
    } else {
      const next = { ...base.keyOverrides };
      for (const [rawId, rawHex] of Object.entries(patch.keyOverrides)) {
        const id = normalizeKeyId(rawId);
        if (!id) continue;
        if (rawHex === null) {
          delete next[id];
          continue;
        }
        const hex = normalizeHexColor(rawHex, '');
        if (hex) next[id] = hex;
      }
      // Match Rust: an over-capacity final map rejects the whole patch.
      if (Object.keys(next).length > MAX_KEY_OVERRIDES) return base;
      base.keyOverrides = next;
    }
  }
  if (patch.preset) base.preset = patch.preset;
  if (isKeyboardCasePreset(patch.casePreset)) base.casePreset = patch.casePreset;
  if (patch.whiteKeyboard !== undefined) base.whiteKeyboard = patch.whiteKeyboard;
  if (patch.keycapHeight !== undefined) {
    base.keycapHeight = normalizeKeycapHeight(patch.keycapHeight, base.keycapHeight);
  }
  if (patch.custom) {
    for (const key of KEYBOARD_SKIN_CUSTOM_KEYS) {
      const value = patch.custom[key];
      if (value !== undefined) base.custom[key] = normalizeHexColor(value, base.custom[key]);
    }
    if (patch.custom.bezel === null) {
      delete base.custom.bezel;
    } else if (patch.custom.bezel !== undefined) {
      base.custom.bezel = normalizeHexColor(patch.custom.bezel, base.custom.shell);
    }
  }
  return base;
}

function normalizeCustom(raw: unknown): KeyboardSkinCustom {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const fallback = DEFAULT_KEYBOARD_SKIN_CUSTOM;
  const custom: KeyboardSkinCustom = {
    keycap: normalizeHexColor(source.keycap, fallback.keycap),
    modifier: normalizeHexColor(source.modifier, fallback.modifier),
    accent: normalizeHexColor(source.accent, fallback.accent),
    legend: normalizeHexColor(source.legend, fallback.legend),
    plate: normalizeHexColor(source.plate, fallback.plate),
    shell: normalizeHexColor(source.shell, fallback.shell),
  };
  const bezel = normalizeHexColor(source.bezel, '');
  if (bezel) custom.bezel = bezel;
  return custom;
}

export function normalizeKeyboardSkin(raw: unknown): KeyboardSkinSettings {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    preset: isKeyboardSkinPreset(source.preset) ? source.preset : 'auto',
    custom: normalizeCustom(source.custom),
    casePreset: isKeyboardCasePreset(source.casePreset) ? source.casePreset : 'follow',
    whiteKeyboard: source.whiteKeyboard === true,
    keyOverrides: normalizeKeyOverrides(source.keyOverrides),
    keycapHeight: normalizeKeycapHeight(source.keycapHeight, 1),
  };
}

export const MAX_KEYBOARD_SKINS_PER_LAYOUT = 16;
export const MAX_KEYBOARD_SKIN_NAME_CHARS = 24;

export interface NamedKeyboardSkin {
  id: string;
  name: string;
  skin: KeyboardSkinSettings;
}

export interface LayoutKeyboardSkins {
  activeId: string;
  skins: NamedKeyboardSkin[];
}

/** Per-layout skin libraries keyed by the settings-level layout id. */
export type KeyboardSkinLibrary = Record<string, LayoutKeyboardSkins>;

export type KeyboardSkinOp =
  | { type: 'patch'; skinId: string; patch: KeyboardSkinPatch }
  | { type: 'select'; skinId: string }
  | { type: 'create'; name: string; sourceSkinId?: string }
  | { type: 'rename'; skinId: string; name: string }
  | { type: 'delete'; skinId: string };

export function normalizeKeyboardSkinName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
  const chars = Array.from(cleaned.trim().split(/\s+/).join(' '));
  return chars.slice(0, MAX_KEYBOARD_SKIN_NAME_CHARS).join('');
}

export function defaultLayoutKeyboardSkins(): LayoutKeyboardSkins {
  return {
    activeId: 'default',
    skins: [
      {
        id: 'default',
        name: '',
        skin: { ...DEFAULT_KEYBOARD_SKIN, custom: { ...DEFAULT_KEYBOARD_SKIN.custom } },
      },
    ],
  };
}

/** The stored library for `layoutId`, or a synthesized default without writing it. */
export function layoutKeyboardSkins(
  library: KeyboardSkinLibrary | undefined,
  layoutId: string,
): LayoutKeyboardSkins {
  return library?.[layoutId] ?? defaultLayoutKeyboardSkins();
}

export function activeKeyboardSkinEntry(
  library: KeyboardSkinLibrary | undefined,
  layoutId: string,
): NamedKeyboardSkin {
  const store = layoutKeyboardSkins(library, layoutId);
  return (
    store.skins.find((entry) => entry.id === store.activeId) ??
    store.skins[0] ??
    defaultLayoutKeyboardSkins().skins[0]
  );
}

/** Selected skin for a layout; the built-in default when the layout has no record. */
export function activeKeyboardSkin(
  library: KeyboardSkinLibrary | undefined,
  layoutId: string,
): KeyboardSkinSettings {
  return normalizeKeyboardSkin(activeKeyboardSkinEntry(library, layoutId).skin);
}

export function withKeyboardSkinPatch(
  library: KeyboardSkinLibrary | undefined,
  layoutId: string,
  skinId: string,
  patch: KeyboardSkinPatch,
): KeyboardSkinLibrary {
  const store = layoutKeyboardSkins(library, layoutId);
  const index = store.skins.findIndex((entry) => entry.id === skinId);
  if (index < 0) return library ?? {};
  const skins = store.skins.slice();
  skins[index] = {
    ...skins[index],
    skin: mergeKeyboardSkinPatch(skins[index].skin, patch),
  };
  return { ...(library ?? {}), [layoutId]: { ...store, skins } };
}

export function withKeyboardSkinSelection(
  library: KeyboardSkinLibrary | undefined,
  layoutId: string,
  skinId: string,
): KeyboardSkinLibrary {
  const store = layoutKeyboardSkins(library, layoutId);
  if (!store.skins.some((entry) => entry.id === skinId)) return library ?? {};
  return { ...(library ?? {}), [layoutId]: { ...store, activeId: skinId } };
}

function parseHex(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Mix towards black (negative) or white (positive); `amount` in -1..1. */
export function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = parseHex(normalizeHexColor(hex, '#000000'));
  const k = Math.max(-1, Math.min(1, amount));
  const target = k < 0 ? 0 : 255;
  const t = Math.abs(k);
  return toHex(r + (target - r) * t, g + (target - g) * t, b + (target - b) * t);
}

/** Legible text colour for a filled swatch of `hex`. */
export function contrastInk(hex: string): string {
  const [r, g, b] = parseHex(normalizeHexColor(hex, '#000000'));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55 ? '#111214' : '#ffffff';
}

/**
 * #rrggbb -> HSV with h in 0..359, s/v in 0..100, for the custom editor.
 * HSV (not HSL) keeps light keycap colours adjustable: at V≈97% raising S still
 * produces a vivid colour, while the equivalent HSL L≈97% stays near-white.
 */
export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const [r0, g0, b0] = parseHex(normalizeHexColor(hex, '#000000'));
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return {
    h: Math.round(h) % 360,
    s: max === 0 ? 0 : Math.round((d / max) * 100),
    v: Math.round(max * 100),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = (((h % 360) + 360) % 360) / 60;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const val = Math.max(0, Math.min(100, v)) / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs((hue % 2) - 1));
  const m = val - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 1) [r, g, b] = [c, x, 0];
  else if (hue < 2) [r, g, b] = [x, c, 0];
  else if (hue < 3) [r, g, b] = [0, c, x];
  else if (hue < 4) [r, g, b] = [0, x, c];
  else if (hue < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

const MECHANICAL_THEME: KeyboardTheme = {
  signature: 'preset:mechanical',
  atlasSignature: 'preset:mechanical',
  keyOverrides: {},
  keycapHeight: 1,
  keyTop: '#f8f8f5',
  keyTopMod: '#efefeb',
  keyTopAccent: '#f4a524',
  keySide: '#d0d2cc',
  keySideMod: '#c7c9c3',
  keySideAccent: '#c27a10',
  ink: '#2c2f36',
  accentInk: '#ffffff',
  plate2d: '#d4d6d1',
  chassis2d: '#24262c',
  threeD: {
    keyTop: '#f9f8f3',
    keyTopMod: '#e6e4db',
    keyTopAccent: '#f59b2e',
    keySide: '#dad7cd',
    keySideMod: '#c4c0b4',
    keySideAccent: '#c4741a',
    ink: '#2b2d34',
    accentInk: '#ffffff',
    plate: '#181a20',
    base: '#202229',
    bezel: '#2c2f38',
  },
  metallic: false,
  metallic2d: false,
  bezel2d: null,
};

const MAC_BLACK_THEME: KeyboardTheme = (() => {
  const finish = macbookFinishes.black;
  return {
    signature: 'preset:macbookBlack',
    atlasSignature: 'preset:macbookBlack',
    keyOverrides: {},
    keycapHeight: 1,
    keyTop: finish.top,
    keyTopMod: finish.top,
    keyTopAccent: finish.top,
    keySide: finish.side,
    keySideMod: finish.side,
    keySideAccent: finish.side,
    ink: finish.ink,
    accentInk: finish.ink,
    plate2d: finish.plate,
    chassis2d: finish.shell,
    threeD: {
      keyTop: finish.top,
      keyTopMod: finish.top,
      keyTopAccent: finish.top,
      keySide: '#18191c',
      keySideMod: '#18191c',
      keySideAccent: '#18191c',
      ink: finish.ink,
      accentInk: finish.ink,
      plate: finish.plate,
      base: finish.base,
      bezel: finish.bezel,
    },
    metallic: true,
    metallic2d: false,
    bezel2d: null,
  };
})();

const MAC_WHITE_THEME: KeyboardTheme = (() => {
  const finish = macbookFinishes.white;
  return {
    signature: 'preset:macbookWhite',
    atlasSignature: 'preset:macbookWhite',
    keyOverrides: {},
    keycapHeight: 1,
    keyTop: finish.top,
    keyTopMod: finish.top,
    keyTopAccent: finish.top,
    keySide: finish.side,
    keySideMod: finish.side,
    keySideAccent: finish.side,
    ink: finish.ink,
    accentInk: finish.ink,
    plate2d: finish.plate,
    chassis2d: finish.shell,
    threeD: {
      keyTop: finish.top,
      keyTopMod: finish.top,
      keyTopAccent: finish.top,
      keySide: finish.side,
      keySideMod: finish.side,
      keySideAccent: finish.side,
      ink: finish.ink,
      accentInk: finish.ink,
      plate: finish.plate,
      base: finish.base,
      bezel: finish.bezel,
    },
    metallic: true,
    metallic2d: false,
    bezel2d: null,
  };
})();

function buildCustomTheme(custom: KeyboardSkinCustom): KeyboardTheme {
  const keySide = shadeHex(custom.keycap, -0.18);
  const keySideMod = shadeHex(custom.modifier, -0.14);
  const keySideAccent = shadeHex(custom.accent, -0.22);
  const signature = `custom:${custom.keycap},${custom.modifier},${custom.accent},${custom.legend},${custom.plate},${custom.shell}`;
  return {
    signature,
    atlasSignature: signature,
    keyOverrides: {},
    keycapHeight: 1,
    keyTop: custom.keycap,
    keyTopMod: custom.modifier,
    keyTopAccent: custom.accent,
    keySide,
    keySideMod,
    keySideAccent,
    ink: custom.legend,
    accentInk: custom.legend,
    plate2d: custom.plate,
    chassis2d: custom.shell,
    threeD: {
      keyTop: custom.keycap,
      keyTopMod: custom.modifier,
      keyTopAccent: custom.accent,
      keySide,
      keySideMod,
      keySideAccent,
      ink: custom.legend,
      accentInk: custom.legend,
      plate: custom.plate,
      base: shadeHex(custom.shell, -0.08),
      bezel: shadeHex(custom.shell, 0.14),
    },
    metallic: false,
    metallic2d: false,
    bezel2d: null,
  };
}

interface CasePalette {
  chassis2d: string;
  base: string;
  bezel: string;
  plate: string;
  plate2d: string;
  metallic: boolean;
  metallic2d: boolean;
  bezel2d: string | null;
}

const CASE_PRESETS: Record<
  Exclude<KeyboardCasePreset, 'follow' | 'custom'>,
  CasePalette
> = {
  graphite: {
    chassis2d: '#24262c',
    base: '#202229',
    bezel: '#2c2f38',
    plate: '#181a20',
    plate2d: '#d4d6d1',
    metallic: false,
    metallic2d: false,
    bezel2d: '#2c2f38',
  },
  silver: {
    chassis2d: '#d5d8da',
    base: '#a7adb1',
    bezel: '#e0e2e3',
    plate: '#9a9ea4',
    plate2d: '#9a9ea4',
    metallic: true,
    metallic2d: true,
    bezel2d: '#e0e2e3',
  },
  midnight: {
    chassis2d: '#232f4d',
    base: '#1b2440',
    bezel: '#2b3a66',
    plate: '#141b33',
    plate2d: '#141b33',
    metallic: false,
    metallic2d: false,
    bezel2d: '#2b3a66',
  },
  sakura: {
    chassis2d: '#e0a3b6',
    base: '#e9b3c5',
    bezel: '#f8dde6',
    plate: '#d894aa',
    plate2d: '#d894aa',
    metallic: false,
    metallic2d: false,
    bezel2d: '#f8dde6',
  },
};

function resolveCasePalette(
  preset: KeyboardCasePreset,
  custom: KeyboardSkinCustom,
  base: KeyboardTheme,
): CasePalette {
  if (preset === 'follow') {
    return {
      chassis2d: base.chassis2d,
      base: base.threeD.base,
      bezel: base.threeD.bezel,
      plate: base.threeD.plate,
      plate2d: base.plate2d,
      metallic: base.metallic,
      metallic2d: false,
      bezel2d: null,
    };
  }
  if (preset === 'custom') {
    const bezel = custom.bezel ?? shadeHex(custom.shell, 0.14);
    return {
      chassis2d: custom.shell,
      base: shadeHex(custom.shell, -0.08),
      bezel,
      plate: custom.plate,
      plate2d: custom.plate,
      metallic: false,
      metallic2d: false,
      bezel2d: bezel,
    };
  }
  return CASE_PRESETS[preset];
}

/**
 * Resolves the effective palette. `auto` preserves the historical look:
 * MacBook layouts follow the legacy white-keyboard flag, every other layout
 * uses the classic mechanical keycaps.
 */
export function resolveKeyboardTheme(
  skin: KeyboardSkinSettings | null | undefined,
  whiteKeyboard: boolean,
  layout: { keycaps: 'sculpted' | 'macbook' },
): KeyboardTheme {
  const settings = normalizeKeyboardSkin(skin);
  let preset = settings.preset;
  if (preset === 'auto') {
    preset =
      layout.keycaps === 'macbook'
        ? whiteKeyboard
          ? 'macbookWhite'
          : 'macbookBlack'
        : 'mechanical';
  }
  const base =
    preset === 'custom'
      ? buildCustomTheme(settings.custom)
      : preset === 'macbookBlack'
        ? MAC_BLACK_THEME
        : preset === 'macbookWhite'
          ? MAC_WHITE_THEME
          : MECHANICAL_THEME;
  const caseColors = resolveCasePalette(settings.casePreset, settings.custom, base);
  const overrideEntries = Object.keys(settings.keyOverrides)
    .sort()
    .map((id) => `${id}:${settings.keyOverrides[id]}`);
  const overrideSignature = overrideEntries.length ? `|k:${overrideEntries.join(';')}` : '';
  const atlasBase =
    preset === 'custom'
      ? `custom-atlas:${settings.custom.keycap},${settings.custom.modifier},${settings.custom.accent},${settings.custom.legend}`
      : base.atlasSignature;
  let signature = base.signature;
  if (settings.casePreset !== 'follow') {
    signature += `|case:${settings.casePreset}`;
    if (settings.casePreset === 'custom') {
      signature += `:${caseColors.chassis2d},${caseColors.base},${caseColors.bezel},${caseColors.plate},${caseColors.plate2d}`;
    }
  }
  if (settings.keycapHeight !== 1) signature += `|h:${settings.keycapHeight}`;
  signature += overrideSignature;
  return {
    ...base,
    signature,
    atlasSignature: atlasBase + overrideSignature,
    keyOverrides: settings.keyOverrides,
    keycapHeight: settings.keycapHeight,
    plate2d: caseColors.plate2d,
    chassis2d: caseColors.chassis2d,
    threeD: {
      ...base.threeD,
      base: caseColors.base,
      bezel: caseColors.bezel,
      plate: caseColors.plate,
    },
    metallic: caseColors.metallic,
    metallic2d: caseColors.metallic2d,
    bezel2d: caseColors.bezel2d,
  };
}

/** Finish value implied by an explicit preset, or null to keep the skin's own. */
export function whiteKeyboardForPreset(preset: KeyboardSkinPreset): boolean | null {
  if (preset === 'macbookWhite') return true;
  if (preset === 'macbookBlack') return false;
  return null;
}
