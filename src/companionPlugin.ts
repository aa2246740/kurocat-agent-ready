import type { CatSkinConfig } from './catSkins';
import type { GamepadInputState } from './gamepadTypes';
import { isWindowsPlatform } from './i18n';
import type { TreatFlavor, TreatPhase } from './treatTypes';

export type CompanionInteractionZone = 'nose' | 'chin' | 'tail' | 'head' | 'body';

export interface CompanionInteractionEvent {
  kind: 'tap' | 'pet';
  zone: CompanionInteractionZone;
  /** Accumulated stroke energy for `pet` interactions (`0..1.4`). */
  energy?: number;
  now: number;
}

export type CompanionActionKind =
  | 'curious'
  | 'cross'
  | 'sleep'
  | 'happy'
  | 'wake'
  | 'tail_pat'
  | 'doze'
  | 'yawn'
  | 'stretch'
  | 'groom'
  | 'knead'
  | 'scruff'
  | 'dizzy'
  | 'boop'
  | 'chin'
  | 'tail_poke'
  | (string & {});

export interface CompanionActionEvent {
  kind: CompanionActionKind;
  durationMs?: number;
  now: number;
}

export interface CompanionDragEvent {
  dragging: boolean;
  velX: number;
  velY: number;
  /** True on the release frame right after an active drag ends. */
  landed?: boolean;
  now: number;
}

export interface CompanionTreatState {
  active: boolean;
  phase: TreatPhase;
  amount: number;
  flavor: TreatFlavor;
  squeezing: boolean;
  tipX: number;
  tipY: number;
}

export interface CompanionTabletState {
  active: boolean;
  drawing: boolean;
  penX: number;
  penY: number;
}

export interface CompanionLayout {
  logicalW: number;
  logicalH?: number;
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  mouseBtnX: number;
  mouseBtnY: number;
  mouseX?: number;
  mouseY?: number;
  isCatFacing?: boolean;
  mouseLeftPress?: number;
  mouseRightPress?: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  keyboardLayout?: '65' | '98' | '108' | 'macbook';
  peekAmount?: number;
  peekEdge?: 'none' | 'left' | 'right';
  cursorWX?: number;
  cursorWY?: number;
  cursorActiveAt?: number;
  // ---- Optional extended host interaction & peripheral snapshots ----
  dragging?: boolean;
  dragVelX?: number;
  scruffAmount?: number;
  scruffSwing?: number;
  dizzyAmount?: number;
  boopAmount?: number;
  chinScratchEnergy?: number;
  chinAmount?: number;
  tailGlanceAmount?: number;
  headphonesOn?: boolean;
  tablet?: CompanionTabletState;
  gamepad?: GamepadInputState;
  treat?: CompanionTreatState;
}

export interface CompanionActiveMoodInfo {
  mode: string;
  /** Mood/expression tier index (unrestricted number: 0, 1, 2, 3, 4, ...). */
  tier: number;
  expressionId: string | null;
  idleActivity: string;
  label: string;
}

export interface CompanionRenderer {
  releaseSprites(): void;
  dispose?(): void;
  onPrivacyModeChanged(active: boolean): void;
  onPrivacyTyping(): void;
  resetLeftHandForMouse(): void;
  onMouseAction(now?: number): void;
  getHandBusyState(now: number): { leftHeld: number; rightHeld: number; rightBusy: boolean };
  triggerTailPreview(pt: { x: number; y: number }, layout: CompanionLayout): void;
  onKeyDown(
    vk: number,
    keyPt: { x: number; y: number },
    layout: CompanionLayout,
    repeat?: boolean,
    useTail?: boolean,
  ): void;
  onKeyUp(vk: number): void;
  update(dt: number, now: number, layout: CompanionLayout): void;
  renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: CompanionLayout,
    peekAmount?: number,
  ): void;
  renderForeground(
    ctx: CanvasRenderingContext2D,
    dt: number,
    now: number,
    layout: CompanionLayout,
  ): void;
  renderEdgePeekHands?(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void;
  getDesiredFrameMs?(now?: number): number;
  getActiveMoodInfo?(privacyMode?: boolean, petEnergy?: number): CompanionActiveMoodInfo;
  triggerSleepDemo?(): void;
  /**
   * Optional unified entry point for host actions & emotion/idle triggers
   * (`curious`, `cross`, `sleep`, `happy`, `wake`, `tail_pat`, `doze`, `yawn`,
   * `stretch`, `groom`, `knead`, `scruff`, `dizzy`, `boop`, `chin`, `tail_poke`,
   * or custom action names). Return `true` to suppress default host fallbacks.
   */
  onAction?(event: CompanionActionEvent): boolean | void;
  /**
   * Optional entry point for direct zone interactions (`tap` / `pet` on
   * `nose` | `chin` | `tail` | `head` | `body`). Return `true` to suppress
   * default host fallbacks.
   */
  onInteraction?(event: CompanionInteractionEvent): boolean | void;
  /** Optional entry point for window drag / scruff-lift transitions & velocity. */
  onDragState?(event: CompanionDragEvent): void;
  /** Optional entry point for live gamepad packets when gamepad mode is active. */
  onGamepadState?(state: GamepadInputState): void;
  /** Optional entry point for treat-feeding state snapshots. */
  onTreatState?(state: CompanionTreatState): void;
  /** Optional entry point for drawing-tablet state changes. */
  onTabletState?(state: CompanionTabletState): void;
}

export interface CompanionPluginContext {
  readonly id: string;
  readonly skin: CatSkinConfig;
  /** Synchronous URL for plugin assets (`kuro-plugin://` in Tauri, `/obs/plugins/` in OBS). */
  assetUrl(relPath: string): string;
  /**
   * Loads a plugin asset into a same-origin Blob URL (automatically revoked when the plugin is
   * unloaded). Prefer this when drawing onto offscreen canvases that call `getImageData()`.
   */
  loadAssetBlobUrl(relPath: string): Promise<string>;
  /** Requests an immediate frame wake on the host canvas engine. */
  requestFrame(): void;
}

export interface CompanionPluginModule {
  createCompanion?: (ctx: CompanionPluginContext) => CompanionRenderer | Promise<CompanionRenderer>;
  default?:
    | ((ctx: CompanionPluginContext) => CompanionRenderer | Promise<CompanionRenderer>)
    | { createCompanion?: (ctx: CompanionPluginContext) => CompanionRenderer | Promise<CompanionRenderer> };
}

export interface LoadedExternalCompanion {
  id: string;
  revision: string;
  renderer: CompanionRenderer;
  dispose: () => void;
}

function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function normalizeRelPath(relPath: string): string {
  return relPath.trim().replace(/^\/+/, '').replace(/\\/g, '/');
}

function guessMimeForPath(relPath: string): string {
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.mjs') || lower.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}

export function resolvePluginAssetUrl(
  pluginId: string,
  relPath: string,
  revision?: string,
): string {
  const cleanRel = normalizeRelPath(relPath);
  const encodedId = encodeURIComponent(pluginId);
  const encodedRel = cleanRel
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const query = revision ? `?v=${encodeURIComponent(revision)}` : '';

  if (isTauriEnvironment()) {
    const base = isWindowsPlatform()
      ? 'http://kuro-plugin.localhost'
      : 'kuro-plugin://localhost';
    return `${base}/${encodedId}/${encodedRel}${query}`;
  }

  const origin =
    typeof window !== 'undefined' && window.location.protocol.startsWith('http')
      ? window.location.origin
      : 'http://127.0.0.1:27421';
  return `${origin}/obs/plugins/${encodedId}/${encodedRel}${query}`;
}

async function readPluginBytes(
  pluginId: string,
  relPath: string,
  revision?: string,
): Promise<ArrayBuffer> {
  const cleanRel = normalizeRelPath(relPath);
  const url = resolvePluginAssetUrl(pluginId, cleanRel, revision);

  try {
    const resp = await fetch(url, { cache: 'no-store' });
    if (resp.ok) {
      return await resp.arrayBuffer();
    }
    if (!isTauriEnvironment()) {
      throw new Error(`HTTP ${resp.status} loading plugin asset ${pluginId}/${cleanRel}`);
    }
  } catch (fetchErr) {
    if (!isTauriEnvironment()) {
      throw fetchErr;
    }
  }

  const { invoke } = await import('@tauri-apps/api/core');
  const raw = await invoke<ArrayBuffer | number[]>('read_companion_plugin_file', {
    pluginId,
    relPath: cleanRel,
  });
  if (raw instanceof ArrayBuffer) {
    return raw;
  }
  return new Uint8Array(raw).buffer;
}

function isValidCompanionRenderer(candidate: unknown): candidate is CompanionRenderer {
  if (!candidate || typeof candidate !== 'object') return false;
  const r = candidate as Record<string, unknown>;
  return (
    typeof r.releaseSprites === 'function' &&
    typeof r.onPrivacyModeChanged === 'function' &&
    typeof r.onPrivacyTyping === 'function' &&
    typeof r.resetLeftHandForMouse === 'function' &&
    typeof r.onMouseAction === 'function' &&
    typeof r.getHandBusyState === 'function' &&
    typeof r.triggerTailPreview === 'function' &&
    typeof r.onKeyDown === 'function' &&
    typeof r.onKeyUp === 'function' &&
    typeof r.update === 'function' &&
    typeof r.renderBody === 'function' &&
    typeof r.renderForeground === 'function'
  );
}

export async function loadExternalCompanionPlugin(
  skin: CatSkinConfig,
  requestFrame: () => void,
): Promise<LoadedExternalCompanion> {
  const meta = skin.plugin;
  if (!meta?.entry) {
    throw new Error(`Skin '${skin.id}' does not declare a plugin entry.`);
  }
  const revision = meta.revision || meta.version || '0';
  const entryBytes = await readPluginBytes(skin.id, meta.entry, revision);
  const moduleBlob = new Blob([entryBytes], { type: 'text/javascript; charset=utf-8' });
  const moduleUrl = URL.createObjectURL(moduleBlob);

  const blobCache = new Map<string, Promise<string>>();
  const createdBlobUrls = new Set<string>();
  let disposed = false;

  const ctx: CompanionPluginContext = {
    id: skin.id,
    skin,
    assetUrl: (relPath: string) => resolvePluginAssetUrl(skin.id, relPath, revision),
    loadAssetBlobUrl: (relPath: string) => {
      const cleanRel = normalizeRelPath(relPath);
      const existing = blobCache.get(cleanRel);
      if (existing) return existing;
      const promise = readPluginBytes(skin.id, cleanRel, revision).then((bytes) => {
        const blob = new Blob([bytes], { type: guessMimeForPath(cleanRel) });
        const url = URL.createObjectURL(blob);
        if (disposed) {
          URL.revokeObjectURL(url);
        } else {
          createdBlobUrls.add(url);
        }
        return url;
      });
      blobCache.set(cleanRel, promise);
      return promise;
    },
    requestFrame,
  };

  let mod: CompanionPluginModule;
  try {
    mod = (await import(/* @vite-ignore */ moduleUrl)) as CompanionPluginModule;
  } finally {
    URL.revokeObjectURL(moduleUrl);
  }

  const factory =
    typeof mod.createCompanion === 'function'
      ? mod.createCompanion
      : typeof mod.default === 'function'
        ? mod.default
        : typeof mod.default === 'object' && typeof mod.default?.createCompanion === 'function'
          ? mod.default.createCompanion
          : null;

  if (!factory) {
    for (const u of createdBlobUrls) URL.revokeObjectURL(u);
    createdBlobUrls.clear();
    throw new Error(`Plugin '${skin.id}' entry '${meta.entry}' must export createCompanion(ctx).`);
  }

  let renderer: CompanionRenderer;
  try {
    const created = await factory(ctx);
    if (!isValidCompanionRenderer(created)) {
      throw new Error(`Plugin '${skin.id}' returned an incomplete CompanionRenderer.`);
    }
    renderer = created;
  } catch (err) {
    disposed = true;
    for (const u of createdBlobUrls) URL.revokeObjectURL(u);
    createdBlobUrls.clear();
    throw err;
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    try {
      renderer.releaseSprites();
    } catch {
      // Ignore cleanup errors from external plugins
    }
    try {
      renderer.dispose?.();
    } catch {
      // Ignore cleanup errors from external plugins
    }
    for (const u of createdBlobUrls) {
      URL.revokeObjectURL(u);
    }
    createdBlobUrls.clear();
    blobCache.clear();
  };

  return {
    id: skin.id,
    revision,
    renderer,
    dispose,
  };
}
