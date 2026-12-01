import './style.css';
import { syncDeskOptions } from './deskOptions';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { DEFAULT_TAIL_KEY_IDS, type KeyboardOrientation, type TailKeyMode } from './tailKeyTypes';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import {
  isNameTagMaterial,
  resolveCatNameTagEntry,
  sanitizeTagName,
  type CatNameTagEntry,
  type CatNameTagMap,
  type NameTagMaterial,
} from './catNameTag';
import type { TreatFlavor } from './treatTypes';
import {
  DEFAULT_KEYBOARD_SKIN_CUSTOM,
  activeKeyboardSkin,
  activeKeyboardSkinEntry,
  hexToHsv,
  hsvToHex,
  isHexColor,
  contrastInk,
  isKeyboardCasePreset,
  isKeyboardSkinPreset,
  layoutKeyboardSkins,
  normalizeKeyboardSkin,
  normalizeKeyboardSkinName,
  resolveKeyPaint,
  resolveKeyboardTheme,
  shadeHex,
  whiteKeyboardForPreset,
  withKeyboardSkinPatch,
  withKeyboardSkinSelection,
  MAX_KEYBOARD_SKINS_PER_LAYOUT,
  type KeyboardSkinLibrary,
  type KeyboardSkinOp,
  type KeyboardSkinPatch,
  type KeyboardSkinSettings,
} from './keyboardSkin';
import {
  replayPendingSettings,
  mergeConfirmedGeneric,
  mergeConfirmedSkin,
  shouldAcceptRecovery,
  shouldAdoptFullReply,
  settleFailedSkinOp,
  type PendingSkinPatch,
} from './settingsQueue';
import {
  getKeyboardLayout,
  getRegisteredCustomLayouts,
  isPresetLayoutId,
  type KeyboardLayoutId,
} from './keyboardLayout';
import { renderLayoutSelect } from './layoutOptions';
import { applyLayoutsFile, findCustomLayout } from './layoutStore';
import {
  applyDomTranslations,
  isMacPlatform,
  isWindowsPlatform,
  localizeBreedName,
  normalizeLanguageSetting,
  onLocaleLoaded,
  setActiveLocale,
  setActiveLocaleAsync,
  t,
} from './i18n';

interface AppSettings {
  x: number | null;
  y: number | null;
  displayId?: string | null;
  windowsDisplayId?: string | null;
  scale: number;
  opacity?: number;
  alwaysOnTop: boolean;
  yieldOnFullscreen?: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  soundEnabled: boolean;
  idlePurrEnabled?: boolean;
  typingSoundEnabled?: boolean;
  soundVolume?: number;
  soundMuted?: boolean;
  expressionHotkeys?: boolean;
  pauseHotkey?: string;
  autostart: boolean;
  autostartAdmin?: boolean;
  catBreed: string;
  laoWuHandover?: boolean;
  mcpEnabled: boolean;
  mcpPort: number;
  keyboardLayout: KeyboardLayoutId;
  trackpadEnabled?: boolean;
  keyboardSkins?: KeyboardSkinLibrary;
  keyboardOrientation: KeyboardOrientation;
  privacyPasswordGuard: boolean;
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  obsEnabled: boolean;
  obsPort: number;
  obsHidePet: boolean;
  liveCaptureEnabled?: boolean;
  liveChromaColor?: 'blue' | 'green' | 'magenta';
  liveHidePet?: boolean;
  renderMode?: '2d' | '3d';
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  catNameTags?: CatNameTagMap;
  headphoneMode?: 'auto' | 'on' | 'off';
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  gamepadMode?: 'auto' | 'off' | 'on';
  eyeGazeMode?: 'screen' | 'window';
  fpsCap?: number;
  language?: string;
  treatFlavor?: TreatFlavor;
  treatFedCount?: number;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
}

interface UpdateProgressEvent {
  stage: 'checking' | 'available' | 'up_to_date' | 'downloading' | 'verifying' | 'installing' | 'error';
  message: string;
  info?: UpdateInfo | null;
}

interface AdminStatus {
  supported: boolean;
  elevated: boolean;
  macInputDiag?: boolean;
  linuxWaylandInputHint?: boolean;
}

interface PetRuntimeStatus {
  visible: boolean;
  pausedGuard: boolean;
  renderer3d?: boolean;
}

interface DisplayOption {
  id: string;
  name: string;
  index: number;
  primary: boolean;
}

interface DisplaySelectorState {
  supported: boolean;
  selectedId: string | null;
  displays: DisplayOption[];
}

type MenuTabId = 'appearance' | 'interact' | 'system';
type InteractSectionId = 'keyboard' | 'peripherals' | 'emotions' | 'companion';

const BREED_COLLAPSED_STORAGE_KEY = 'kurocat_breed_collapsed';
const INTERACT_COLLAPSED_STORAGE_KEY = 'kurocat_interact_collapsed_v2';

const DEFAULT_INTERACT_COLLAPSED: Record<InteractSectionId, boolean> = {
  keyboard: true,
  peripherals: true,
  emotions: true,
  companion: false,
};

function loadBreedCollapsed(): boolean {
  try {
    return window.localStorage.getItem(BREED_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveBreedCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(BREED_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function loadInteractCollapsed(): Record<InteractSectionId, boolean> {
  const out: Record<InteractSectionId, boolean> = { ...DEFAULT_INTERACT_COLLAPSED };
  try {
    const raw = window.localStorage.getItem(INTERACT_COLLAPSED_STORAGE_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<Record<InteractSectionId, unknown>>;
    (Object.keys(out) as InteractSectionId[]).forEach((k) => {
      if (typeof parsed[k] === 'boolean') {
        out[k] = parsed[k] as boolean;
      }
    });
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveInteractCollapsed(state: Record<InteractSectionId, boolean>): void {
  try {
    window.localStorage.setItem(INTERACT_COLLAPSED_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  opacity: 1,
  alwaysOnTop: true,
  yieldOnFullscreen: false,
  clickThroughLocked: false,
  showKeyBubbles: true,
  soundEnabled: true,
  idlePurrEnabled: false,
  typingSoundEnabled: false,
  soundVolume: 1,
  soundMuted: false,
  expressionHotkeys: true,
  pauseHotkey: 'Alt+Shift+P',
  autostart: true,
  autostartAdmin: false,
  catBreed: 'black',
  laoWuHandover: true,
  mcpEnabled: true,
  mcpPort: 27420,
  keyboardLayout: isMacPlatform() ? 'macbook' : '65',
  trackpadEnabled: false,
  keyboardSkins: {},
  keyboardOrientation: 'cat',
  privacyPasswordGuard: true,
  tailKeyMode: 'smart',
  tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
  obsEnabled: false,
  obsPort: 27421,
  obsHidePet: false,
  liveCaptureEnabled: false,
  liveChromaColor: 'blue',
  liveHidePet: false,
  renderMode: '3d',
  collarColor: 'none',
  catNameTags: {},
  headphoneMode: 'off',
  tabletMode: 'auto',
  gamepadMode: 'auto',
  eyeGazeMode: 'screen',
  fpsCap: 0,
  language: 'auto',
  treatFlavor: 'tuna',
  treatFedCount: 0,
};

let catList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];
let resolvedBackendLocale: string | null = null;
let sliderDragging = false;
let opacitySliderDragging = false;
let volumeSliderDragging = false;
let currentAppVersion = '5.1.7';
let cachedUpdateInfo: UpdateInfo | null = null;
let updateBusy = false;
let activeTab: MenuTabId = 'appearance';
let breedCollapsed = loadBreedCollapsed();
let interactCollapsed: Record<InteractSectionId, boolean> = loadInteractCollapsed();
let shouldScrollActiveBreed = true;
let settingsPatchSeq = 0;
let settingsPatchChain: Promise<void> = Promise.resolve();
let pendingSettingsPatches: Array<Partial<AppSettings>> = [];
let pendingSkinPatches: PendingSkinPatch[] = [];
let confirmedSettings: AppSettings | null = null;
let confirmedEpoch = 0;
let padUnavailable = false;
let adminStatus: AdminStatus = { supported: false, elevated: false, macInputDiag: false };
let petRuntimeStatus: PetRuntimeStatus = { visible: true, pausedGuard: false };
let rendererEpoch = 0;
let displaySelectorState: DisplaySelectorState = {
  supported: false,
  selectedId: null,
  displays: [],
};
let pauseHotkeyStatus: 'active' | 'conflict' | 'disabled' = 'active';
let recordingPauseHotkey = false;
let nameTagComposing = false;
let nameTagDebounceTimer: number | null = null;
let lastSyncedTagBreed = '';

const menuEl = document.getElementById('context-menu') as HTMLDivElement;
const tabBodyEl = document.getElementById('menu-tab-body') as HTMLDivElement | null;
const breedCardEl = document.getElementById('breed-card') as HTMLElement | null;
const btnBreedCollapseEl = document.getElementById('btn-breed-collapse') as HTMLButtonElement | null;
const breedActivePreviewEl = document.getElementById('breed-active-preview') as HTMLSpanElement | null;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const breedCountEl = document.getElementById('breed-count') as HTMLSpanElement | null;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const opacitySliderEl = document.getElementById('opacity-slider') as HTMLInputElement | null;
const opacityValueEl = document.getElementById('opacity-value') as HTMLButtonElement | null;
const volumeSliderEl = document.getElementById('volume-slider') as HTMLInputElement | null;
const volumeValueEl = document.getElementById('volume-value') as HTMLButtonElement | null;
const btnVolumeMuteEl = document.getElementById('btn-volume-mute') as HTMLButtonElement | null;
const btnHeaderMuteEl = document.getElementById('btn-header-mute') as HTMLButtonElement | null;
const tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement;
const tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement;
const kbSummaryPillEl = document.getElementById('kb-summary-pill') as HTMLSpanElement | null;
const peripheralsSummaryPillEl = document.getElementById('peripherals-summary-pill') as HTMLSpanElement | null;
const emotionsSummaryPillEl = document.getElementById('emotions-summary-pill') as HTMLSpanElement | null;
const treatFedBadgeEl = document.getElementById('treat-fed-badge') as HTMLSpanElement | null;
const btnOpenTailPickerEl = document.getElementById('btn-open-tail-picker') as HTMLButtonElement | null;
const langSelectEl = document.getElementById('lang-select') as HTMLSelectElement | null;
const kbLayoutSelectEl = document.getElementById('kb-layout-select') as HTMLSelectElement | null;
const petStatusBannerEl = document.getElementById('pet-status-banner') as HTMLDivElement | null;
const petStatusTextEl = document.getElementById('pet-status-text') as HTMLSpanElement | null;
const btnPetStatusRestoreEl = document.getElementById('btn-pet-status-restore') as HTMLButtonElement | null;
const displaySelectRowEl = document.getElementById('display-select-row') as HTMLDivElement | null;
const displaySelectEl = document.getElementById('display-select') as HTMLSelectElement | null;
const btnHeaderAdminEl = document.getElementById('btn-header-admin') as HTMLButtonElement | null;
const btnRestartAdminEl = document.getElementById('btn-restart-admin') as HTMLButtonElement | null;
const adminRestartLabelEl = document.getElementById('admin-restart-label') as HTMLSpanElement | null;
const swAutostartEl = document.getElementById('sw-autostart') as HTMLButtonElement | null;
const autostartAdminWrapEl = document.getElementById('autostart-admin-wrap') as HTMLDivElement | null;
const swAutostartAdminEl = document.getElementById('sw-autostart-admin') as HTMLButtonElement | null;
const btnMacInputDiagEl = document.getElementById('btn-mac-input-diag') as HTMLButtonElement | null;
const macInputDiagLabelEl = document.getElementById('mac-input-diag-label') as HTMLSpanElement | null;
const btnHeaderLockEl = document.getElementById('btn-header-lock') as HTMLButtonElement | null;
const mcpCardBodyEl = document.getElementById('mcp-card-body') as HTMLDivElement | null;
const obsCardBodyEl = document.getElementById('obs-card-body') as HTMLDivElement | null;
const obsPortPillEl = document.getElementById('obs-port-pill') as HTMLSpanElement | null;
const liveCardBodyEl = document.getElementById('live-card-body') as HTMLDivElement | null;
const btnCheckUpdateEl = document.getElementById('btn-check-update') as HTMLButtonElement | null;
const lockKbdEl = document.getElementById('lock-kbd') as HTMLElement | null;
const emotionHotkeysKbdEl = document.getElementById('emotion-hotkeys-kbd') as HTMLElement | null;
const btnPauseHotkeyEl = document.getElementById('btn-pause-hotkey') as HTMLButtonElement | null;
const btnPauseHotkeyClearEl = document.getElementById('btn-pause-hotkey-clear') as HTMLButtonElement | null;
const pauseHotkeyHintEl = document.getElementById('pause-hotkey-hint') as HTMLDivElement | null;
const nameTagSwitch = document.querySelector<HTMLInputElement>('#nametag-enabled');
const nameTagRowEl = document.getElementById('nametag-row') as HTMLDivElement | null;
const nameTagInputEl = document.getElementById('nametag-input') as HTMLInputElement | null;
const nameTagClearBtnEl = document.getElementById('nametag-clear-btn') as HTMLButtonElement | null;
const nameTagMatRowEl = document.getElementById('nametag-mat-row') as HTMLDivElement | null;

const STANDALONE_HOTKEY_CODES = new Set([
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'Pause', 'ScrollLock',
]);

function normalizeKeyboardEventToPauseHotkey(e: KeyboardEvent): string | null {
  const code = e.code || '';
  if (
    !code ||
    code.startsWith('Control') ||
    code.startsWith('Alt') ||
    code.startsWith('Shift') ||
    code.startsWith('Meta') ||
    code === 'OSLeft' ||
    code === 'OSRight'
  ) {
    return null;
  }

  let keyPart: string | null = null;
  if (/^Key[A-Z]$/.test(code)) {
    keyPart = code.slice(3);
  } else if (/^Digit[0-9]$/.test(code)) {
    keyPart = code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(code)) {
    keyPart = code;
  } else if (
    code === 'Pause' ||
    code === 'ScrollLock' ||
    code === 'Insert' ||
    code === 'Delete' ||
    code === 'Home' ||
    code === 'End' ||
    code === 'PageUp' ||
    code === 'PageDown' ||
    code === 'Space' ||
    code === 'Backquote' ||
    code === 'Minus' ||
    code === 'Equal' ||
    code === 'BracketLeft' ||
    code === 'BracketRight' ||
    code === 'Semicolon' ||
    code === 'Quote' ||
    code === 'Comma' ||
    code === 'Period' ||
    code === 'Slash' ||
    code === 'Backslash'
  ) {
    keyPart = code;
  }
  if (!keyPart) return null;

  const hasCtrl = e.ctrlKey || e.metaKey;
  const hasAlt = e.altKey;
  const hasShift = e.shiftKey;
  if (!STANDALONE_HOTKEY_CODES.has(keyPart) && !hasCtrl && !hasAlt && !hasShift) {
    return null;
  }

  const parts: string[] = [];
  if (hasCtrl) parts.push('Ctrl');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  parts.push(keyPart);
  return parts.join('+');
}

function renderPauseHotkeyUI(): void {
  const spec = (settings.pauseHotkey ?? '').trim();
  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.classList.toggle('is-recording', recordingPauseHotkey);
    btnPauseHotkeyEl.classList.toggle('is-unset', !recordingPauseHotkey && !spec);
    btnPauseHotkeyEl.classList.toggle(
      'is-conflict',
      !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict',
    );
    if (recordingPauseHotkey) {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_recording');
    } else if (spec) {
      btnPauseHotkeyEl.textContent = isMacPlatform()
        ? spec.replace(/Ctrl/g, '⌃').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
        : spec;
    } else {
      btnPauseHotkeyEl.textContent = t('menu.pause_hotkey_unset');
    }
  }
  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.classList.toggle('hidden', !spec && !recordingPauseHotkey);
    btnPauseHotkeyClearEl.setAttribute('aria-label', t('menu.pause_hotkey_clear'));
  }
  if (pauseHotkeyHintEl) {
    const showConflict = !recordingPauseHotkey && Boolean(spec) && pauseHotkeyStatus === 'conflict';
    pauseHotkeyHintEl.classList.toggle('hidden', !showConflict);
    pauseHotkeyHintEl.textContent = showConflict ? t('menu.pause_hotkey_conflict') : '';
  }
}

function formatBreedPillLabel(cat: CatSkinConfig): string {
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  if (cat.emoji) {
    return displayName.startsWith(cat.emoji) ? displayName : `${cat.emoji} ${displayName}`;
  }
  return `🐱 ${displayName}`;
}

function formatHeaderCatName(cat: CatSkinConfig): string {
  const emoji = cat.emoji || '🐱';
  const displayName = localizeBreedName(cat.id, cat.name, cat.builtin);
  const bareName =
    cat.emoji && displayName.startsWith(cat.emoji)
      ? displayName.slice(cat.emoji.length).trimStart()
      : displayName;
  return `${emoji} KuroCat · ${bareName}`;
}

function switchTab(nextTab: MenuTabId): void {
  activeTab = nextTab;
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== activeTab);
  });
  if (tabBodyEl) {
    tabBodyEl.scrollTop = 0;
  }
}

function renderFooterUpdateState(customLabel?: string, ready = false): void {
  const hint = document.getElementById('update-hint');
  const isReady = ready || Boolean(cachedUpdateInfo?.hasUpdate);
  if (btnCheckUpdateEl) {
    btnCheckUpdateEl.classList.toggle('update-ready', isReady);
  }
  if (!hint) return;
  if (customLabel) {
    hint.textContent = customLabel;
  } else if (cachedUpdateInfo?.hasUpdate) {
    hint.textContent = `⬆ ${t('menu.update_ready', { ver: cachedUpdateInfo.latestVersion })}`;
  } else {
    hint.textContent = t('menu.check_update', { ver: currentAppVersion });
  }
}

function closeMenu(): void {
  void invoke('close_context_menu');
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(150, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (150 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
}

function normalizeOpacity(opacityVal: number | undefined): number {
  if (typeof opacityVal !== 'number' || !Number.isFinite(opacityVal)) return 1;
  const normalized = opacityVal >= 10 && opacityVal <= 100 ? opacityVal / 100 : opacityVal;
  return Math.max(0.2, Math.min(1, normalized));
}

function updateOpacitySliderVisual(opacityVal: number | undefined): void {
  const pctNum = Math.round(normalizeOpacity(opacityVal) * 100);
  if (opacitySliderEl) {
    opacitySliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (100 - 20)) * 100;
    opacitySliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (opacityValueEl) {
    opacityValueEl.textContent = `${pctNum}%`;
  }
}

function normalizeVolume(volumeVal: number | undefined): number {
  if (typeof volumeVal !== 'number' || !Number.isFinite(volumeVal)) return 1;
  const normalized = volumeVal >= 10 && volumeVal <= 100 ? volumeVal / 100 : volumeVal;
  return Math.max(0, Math.min(1, normalized));
}

function updateVolumeSliderVisual(volumeVal: number | undefined, mutedFlag: boolean | undefined): void {
  const norm = normalizeVolume(volumeVal);
  const pctNum = Math.round(norm * 100);
  const effectivelyMuted = Boolean(mutedFlag) || pctNum === 0;
  if (volumeSliderEl) {
    volumeSliderEl.value = String(pctNum);
    volumeSliderEl.style.setProperty('--pct', `${pctNum}%`);
    volumeSliderEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (volumeValueEl) {
    volumeValueEl.textContent = effectivelyMuted ? t('menu.muted_short') : `${pctNum}%`;
    volumeValueEl.classList.toggle('is-muted', effectivelyMuted);
  }
  if (btnVolumeMuteEl) {
    btnVolumeMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnVolumeMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
  if (btnHeaderMuteEl) {
    btnHeaderMuteEl.classList.toggle('is-muted', effectivelyMuted);
    btnHeaderMuteEl.setAttribute('aria-pressed', effectivelyMuted ? 'true' : 'false');
  }
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;

  if (breedCountEl) {
    breedCountEl.textContent = String(catList.length);
  }
  if (breedCardEl) {
    breedCardEl.classList.toggle('is-collapsed', breedCollapsed);
  }
  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.setAttribute('aria-expanded', breedCollapsed ? 'false' : 'true');
  }

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  if (breedActivePreviewEl) {
    breedActivePreviewEl.textContent = activeCat ? formatBreedPillLabel(activeCat) : '';
    breedActivePreviewEl.classList.toggle('hidden', !breedCollapsed || !activeCat);
  }

  breedPillsEl.innerHTML = '';

  let activeBtn: HTMLButtonElement | null = null;
  for (const cat of catList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    const label = formatBreedPillLabel(cat);
    btn.title = label;

    const swatch = document.createElement('span');
    swatch.className = 'breed-swatch';
    swatch.style.background = cat.furColor || cat.accentColor || '#c8f538';
    btn.appendChild(swatch);

    const text = document.createElement('span');
    text.className = 'breed-pill-label';
    text.textContent = label;
    btn.appendChild(text);

    if (cat.builtin === false) {
      const dot = document.createElement('span');
      dot.className = 'breed-custom-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '✦';
      btn.appendChild(dot);
    }

    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#c8f538');
    btn.style.setProperty('--pill-accent', accent);
    const isActive = cat.id === settings.catBreed;
    btn.classList.toggle('active', isActive);
    if (isActive) activeBtn = btn;
    breedPillsEl.appendChild(btn);
  }

  if (!breedCollapsed && shouldScrollActiveBreed && activeBtn) {
    shouldScrollActiveBreed = false;
    requestAnimationFrame(() => {
      activeBtn?.scrollIntoView({ block: 'nearest' });
    });
  }
}

function interactionLayoutLabel(): string {
  const raw = (settings.keyboardLayout || '65').trim();
  if (raw === '65') return t('menu.kb_65_short');
  if (raw === '98') return t('menu.kb_98_short');
  if (raw === '108') return t('menu.kb_108_short');
  if (raw === 'macbook') return t('menu.kb_macbook');
  const custom = getRegisteredCustomLayouts().find((def) => def.baseId === raw);
  if (custom) return custom.name;
  return t('menu.kb_unavailable');
}

function syncInteractCollapseUI(): void {
  const kbLabel = interactionLayoutLabel();
  const orientKey = settings.keyboardOrientation === 'viewer' ? 'menu.kb_viewer' : 'menu.kb_cat';
  if (kbSummaryPillEl) {
    kbSummaryPillEl.textContent = `${kbLabel} · ${t(orientKey)}`;
    kbSummaryPillEl.classList.toggle('hidden', !interactCollapsed.keyboard);
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  if (peripheralsSummaryPillEl) {
    peripheralsSummaryPillEl.textContent =
      tailMode === 'custom'
        ? `${t('menu.tail_badge_custom')} · ${t('menu.tail_keys_count', { count: tailIds.length })}`
        : t(`menu.tail_badge_${tailMode}`);
    peripheralsSummaryPillEl.classList.toggle('hidden', !interactCollapsed.peripherals);
  }

  if (emotionsSummaryPillEl) {
    emotionsSummaryPillEl.classList.toggle('hidden', !interactCollapsed.emotions);
  }

  (Object.keys(interactCollapsed) as InteractSectionId[]).forEach((sectionId) => {
    const collapsed = interactCollapsed[sectionId];
    const card = document.querySelector<HTMLElement>(`[data-collapse-card="${sectionId}"]`);
    const btn = document.querySelector<HTMLButtonElement>(`[data-collapse-toggle="${sectionId}"]`);
    if (card) card.classList.toggle('is-collapsed', collapsed);
    if (btn) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });
}

function normalizeTreatFlavor(raw: string | undefined): TreatFlavor {
  if (raw === 'chicken' || raw === 'salmon' || raw === 'bonito') return raw;
  return 'tuna';
}

function setToggleSwitch(id: string, on: boolean): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('is-on', on);
  el.setAttribute('aria-checked', on ? 'true' : 'false');
}

function syncPetRuntimeUI(): void {
  setToggleSwitch('sw-pet-visible', petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard);
  setToggleSwitch('sw-pause-guard', petRuntimeStatus.pausedGuard);

  if (petStatusBannerEl) {
    const showBanner = petRuntimeStatus.pausedGuard || !petRuntimeStatus.visible;
    petStatusBannerEl.classList.toggle('hidden', !showBanner);
    petStatusBannerEl.classList.toggle('is-paused', petRuntimeStatus.pausedGuard);
    if (petStatusTextEl) {
      const statusText = t(
        petRuntimeStatus.pausedGuard ? 'menu.pet_paused_banner' : 'menu.pet_hidden_banner',
      );
      petStatusTextEl.textContent = statusText;
      petStatusTextEl.title = statusText;
    }
    if (btnPetStatusRestoreEl) {
      btnPetStatusRestoreEl.textContent = t(
        petRuntimeStatus.pausedGuard ? 'menu.resume_pet_btn' : 'menu.show_pet_btn',
      );
    }
  }
}

function syncDisplaySelectTooltip(): void {
  if (!displaySelectEl) return;
  const selectedOpt = displaySelectEl.options[displaySelectEl.selectedIndex];
  displaySelectEl.title = selectedOpt?.textContent ?? '';
}

function syncDisplaySelectorUI(): void {
  if (!displaySelectRowEl || !displaySelectEl) return;
  const shouldShow =
    displaySelectorState.supported &&
    (displaySelectorState.displays.length > 1 || Boolean(displaySelectorState.selectedId));
  displaySelectRowEl.classList.toggle('hidden', !shouldShow);
  if (!shouldShow) {
    displaySelectEl.title = '';
    return;
  }

  const currentVal = displaySelectorState.selectedId ?? '';
  displaySelectEl.innerHTML = '';

  const freeOpt = document.createElement('option');
  freeOpt.value = '';
  freeOpt.textContent = t('menu.display_free');
  displaySelectEl.appendChild(freeOpt);

  for (const d of displaySelectorState.displays) {
    const opt = document.createElement('option');
    opt.value = d.id;
    const role = d.primary ? t('menu.display_primary') : t('menu.display_nth', { n: d.index });
    opt.textContent = d.name ? `${d.name} (${role})` : role;
    displaySelectEl.appendChild(opt);
  }

  displaySelectEl.value = currentVal;
  syncDisplaySelectTooltip();
}

const KEYBOARD_SKIN_PARTS = [
  'keycap',
  'modifier',
  'accent',
  'legend',
  'plate',
  'shell',
] as const;
type SkinChannel = (typeof KEYBOARD_SKIN_PARTS)[number];
const KEYBOARD_CASE_PARTS = ['body', 'bezel', 'plate'] as const;
type CasePart = (typeof KEYBOARD_CASE_PARTS)[number];
type SkinEditMode = 'skin' | 'case' | 'key';
let skinEditMode: SkinEditMode = 'skin';
let skinEditPart: SkinChannel = 'keycap';
let caseEditPart: CasePart = 'body';
let selectedKeyId: string | null = null;
let skinTuningTarget: string | null = null;
let skinTuningColor: string | null = null;
let skinOpBusy = false;
let skinNameMode: 'create' | 'copy' | 'rename' | null = null;
let skinDeleteArmed = false;
let skinDeleteTimer: number | null = null;
let profileUiKey = '';

/** False when settings point at a custom layout that no longer exists. */
function currentSkinLayoutAvailable(): boolean {
  const id = settings.keyboardLayout;
  return isPresetLayoutId(id) || findCustomLayout(id) !== null;
}

function currentKeyboardSkin(): KeyboardSkinSettings {
  const layoutId = getKeyboardLayout(settings.keyboardLayout).baseId;
  return activeKeyboardSkin(settings.keyboardSkins, layoutId);
}

function currentSkinTheme(skin: KeyboardSkinSettings) {
  return resolveKeyboardTheme(
    skin,
    skin.whiteKeyboard,
    getKeyboardLayout(settings.keyboardLayout),
  );
}

/** Palette lookups follow the pet window's reported active renderer (2D for DaFeiYu/Win7/WebGL). */
function effective3D(): boolean {
  if (settings.renderMode === '2d' || settings.catBreed === 'dafeiyu') return false;
  return petRuntimeStatus.renderer3d === true;
}

function caseCustomColor(skin: KeyboardSkinSettings, part: CasePart): string {
  if (part === 'body') return skin.custom.shell;
  if (part === 'plate') return skin.custom.plate;
  return skin.custom.bezel ?? shadeHex(skin.custom.shell, 0.14);
}

function activeEditColor(skin: KeyboardSkinSettings): string | null {
  if (skinEditMode === 'skin') {
    return skin.preset === 'custom' ? skin.custom[skinEditPart] : null;
  }
  if (skinEditMode === 'case') {
    return skin.casePreset === 'custom' ? caseCustomColor(skin, caseEditPart) : null;
  }
  if (!selectedKeyId) return null;
  const override = skin.keyOverrides[selectedKeyId];
  if (override) return override;
  const layout = getKeyboardLayout(settings.keyboardLayout);
  const spec = layout.keys.find((key) => key.id === selectedKeyId);
  if (!spec) return null;
  return resolveKeyPaint(
    currentSkinTheme(skin),
    spec,
    layout.keycaps === 'macbook',
    effective3D(),
  ).top;
}

function activeSwatch(): HTMLElement | null {
  if (skinEditMode === 'skin') {
    return document.querySelector<HTMLElement>(
      `[data-skinpart="${skinEditPart}"] .kb-skin-swatch`,
    );
  }
  if (skinEditMode === 'case') {
    return document.querySelector<HTMLElement>(
      `[data-casepart="${caseEditPart}"] .kb-skin-swatch`,
    );
  }
  return null;
}

let pickerHsv = { h: 0, s: 0, v: 100 };

interface SkinEditTarget {
  layoutId: string;
  skinId: string;
  mode: SkinEditMode;
  part: SkinChannel;
  casePart: CasePart;
  keyId: string | null;
}

function captureEditTarget(): SkinEditTarget {
  const layoutId = getKeyboardLayout(settings.keyboardLayout).baseId;
  return {
    layoutId,
    skinId: activeKeyboardSkinEntry(settings.keyboardSkins, layoutId).id,
    mode: skinEditMode,
    part: skinEditPart,
    casePart: caseEditPart,
    keyId: selectedKeyId,
  };
}

function targetKey(target: SkinEditTarget): string {
  const prefix = `${target.layoutId}:${target.skinId}`;
  if (target.mode === 'skin') return `${prefix}:skin:${target.part}`;
  if (target.mode === 'case') return `${prefix}:case:${target.casePart}`;
  return `${prefix}:key:${target.keyId}`;
}

function targetPatch(target: SkinEditTarget, hex: string): KeyboardSkinPatch {
  if (target.mode === 'skin') return { custom: { [target.part]: hex } };
  if (target.mode === 'case') {
    if (target.casePart === 'body') return { custom: { shell: hex } };
    if (target.casePart === 'bezel') return { custom: { bezel: hex } };
    return { custom: { plate: hex } };
  }
  return target.keyId ? { keyOverrides: { [target.keyId]: hex } } : {};
}

function renderSkinPicker(hsv: { h: number; s: number; v: number }, exactHex?: string): void {
  const sv = document.getElementById('kb-skin-sv');
  const cursor = document.getElementById('kb-skin-sv-cursor');
  const hueEl = document.getElementById('kb-skin-hue') as HTMLInputElement | null;
  const preview = document.getElementById('kb-skin-color-preview');
  const hexEl = document.getElementById('kb-skin-hex') as HTMLInputElement | null;
  const hex = exactHex ?? hsvToHex(hsv.h, hsv.s, hsv.v);
  sv?.style.setProperty('--kb-skin-hue-color', hsvToHex(hsv.h, 100, 100));
  if (cursor) {
    cursor.style.left = `${hsv.s}%`;
    cursor.style.top = `${100 - hsv.v}%`;
  }
  if (hueEl) hueEl.value = String(hsv.h);
  if (preview) preview.style.background = hex;
  if (hexEl && document.activeElement !== hexEl) hexEl.value = hex;
  const swatch = activeSwatch();
  if (swatch) swatch.style.background = hex;
}

function syncSkinPicker(skin: KeyboardSkinSettings): void {
  const tuning = document.getElementById('kb-skin-tuning');
  const stored = activeEditColor(skin);
  const target = stored ? targetKey(captureEditTarget()) : null;
  if (!stored || !target) {
    tuning?.classList.add('hidden');
    skinTuningTarget = null;
    skinTuningColor = null;
    return;
  }
  tuning?.classList.remove('hidden');
  if (skinTuningTarget === target && skinTuningColor === stored) return;
  skinTuningTarget = target;
  skinTuningColor = stored;
  pickerHsv = hexToHsv(stored);
  renderSkinPicker(pickerHsv, stored);
}

let keyPreviewLayout = '';

function updateKeyPreviewState(skin: KeyboardSkinSettings): void {
  const root = document.getElementById('kb-key-preview');
  if (!root) return;
  const layout = getKeyboardLayout(settings.keyboardLayout);
  const macbook = layout.keycaps === 'macbook';
  const threeD = effective3D();
  const theme = currentSkinTheme(skin);
  const specs = new Map(layout.keys.map((key) => [key.id, key]));
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-preview-key]')) {
    const id = button.dataset.previewKey;
    if (!id) continue;
    const override = skin.keyOverrides[id];
    const selected = selectedKeyId === id;
    const spec = specs.get(id);
    // The selected key must still show its colour: selection is an outline, not a fill.
    const base = spec ? resolveKeyPaint(theme, spec, macbook, threeD).top : null;
    const shown = override ?? (selected ? base : null);
    button.classList.toggle('overridden', Boolean(override));
    button.classList.toggle('selected', selected);
    if (shown) {
      button.style.background = shown;
      button.style.color = contrastInk(shown);
    } else {
      button.style.background = '';
      button.style.color = '';
    }
  }
}

function renderKeyPreview(skin: KeyboardSkinSettings): void {
  const layout = getKeyboardLayout(settings.keyboardLayout);
  if (selectedKeyId && !layout.keys.some((key) => key.id === selectedKeyId)) {
    selectedKeyId = null;
  }
  const root = document.getElementById('kb-key-preview');
  if (root && keyPreviewLayout !== layout.id) {
    keyPreviewLayout = layout.id;
    root.replaceChildren();
    root.style.aspectRatio = `${layout.totalUnits} / ${layout.totalRows}`;
    for (const key of layout.keys) {
      const rowY = key.rowY ?? key.row;
      const rowSpan = key.rowSpan ?? 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'kb-key-btn';
      button.style.left = `calc(${(key.uStart / layout.totalUnits) * 100}% + 1px)`;
      button.style.top = `calc(${(rowY / layout.totalRows) * 100}% + 1px)`;
      button.style.width = `calc(${(key.uWidth / layout.totalUnits) * 100}% - 2px)`;
      button.style.height = `calc(${(rowSpan / layout.totalRows) * 100}% - 2px)`;
      button.dataset.previewKey = key.id;
      button.textContent = key.id === 'space' ? '␣' : key.label || key.id;
      button.title = key.id;
      button.setAttribute('aria-label', key.id);
      button.addEventListener('click', () => {
        selectedKeyId = key.id;
        skinEditMode = 'key';
        syncKeyboardSkinUI();
      });
      root.appendChild(button);
    }
  }
  updateKeyPreviewState(skin);
}

function skinDisplayName(name: string): string {
  return name || t('menu.kb_skin_default');
}

function setSkinNameForm(mode: 'create' | 'copy' | 'rename' | null): void {
  skinNameMode = mode;
  const row = document.getElementById('kb-skin-name-row');
  const input = document.getElementById('kb-skin-name-input') as HTMLInputElement | null;
  const label = document.getElementById('kb-skin-name-label');
  if (!row) return;
  row.classList.toggle('hidden', mode === null);
  if (mode === null || !input) return;
  const layoutId = settings.keyboardLayout;
  const store = layoutKeyboardSkins(settings.keyboardSkins, layoutId);
  const active = activeKeyboardSkinEntry(settings.keyboardSkins, layoutId);
  input.value =
    mode === 'rename'
      ? active.name
      : t('menu.kb_skin_numbered', { n: store.skins.length + 1 });
  if (label) {
    label.textContent = t(
      mode === 'rename'
        ? 'menu.kb_skin_rename'
        : mode === 'copy'
          ? 'menu.kb_skin_copy'
          : 'menu.kb_skin_new',
    );
  }
  input.focus();
  input.select();
}

function disarmSkinDelete(): void {
  skinDeleteArmed = false;
  if (skinDeleteTimer !== null) {
    window.clearTimeout(skinDeleteTimer);
    skinDeleteTimer = null;
  }
  const button = document.getElementById('kb-skin-profile-delete');
  if (button) button.textContent = t('menu.kb_skin_delete');
}

function submitSkinName(): void {
  const mode = skinNameMode;
  const input = document.getElementById('kb-skin-name-input') as HTMLInputElement | null;
  if (!mode || !input) return;
  if (!currentSkinLayoutAvailable()) return;
  const name = normalizeKeyboardSkinName(input.value);
  if (!name) {
    input.focus();
    return;
  }
  const layoutId = settings.keyboardLayout;
  const skinId = activeKeyboardSkinEntry(settings.keyboardSkins, layoutId).id;
  setSkinNameForm(null);
  void applyKeyboardSkinOp(
    layoutId,
    mode === 'rename'
      ? { type: 'rename', skinId, name }
      : { type: 'create', name, ...(mode === 'copy' ? { sourceSkinId: skinId } : {}) },
  );
}

function deleteActiveKeyboardSkin(): void {
  if (!currentSkinLayoutAvailable()) return;
  const layoutId = settings.keyboardLayout;
  const store = layoutKeyboardSkins(settings.keyboardSkins, layoutId);
  if (store.skins.length <= 1) return;
  if (!skinDeleteArmed) {
    skinDeleteArmed = true;
    const button = document.getElementById('kb-skin-profile-delete');
    if (button) button.textContent = t('menu.kb_skin_delete_confirm');
    skinDeleteTimer = window.setTimeout(disarmSkinDelete, 3200);
    return;
  }
  disarmSkinDelete();
  const skinId = activeKeyboardSkinEntry(settings.keyboardSkins, layoutId).id;
  void applyKeyboardSkinOp(layoutId, { type: 'delete', skinId });
}

function selectKeyboardSkin(skinId: string): void {
  const layoutId = settings.keyboardLayout;
  if (skinOpBusy || !currentSkinLayoutAvailable()) return;
  if (activeKeyboardSkinEntry(settings.keyboardSkins, layoutId).id === skinId) return;
  const pending: PendingSkinPatch = { layoutId, skinId, select: true };
  pendingSkinPatches.push(pending);
  settings = {
    ...settings,
    keyboardSkins: withKeyboardSkinSelection(settings.keyboardSkins, layoutId, skinId),
  };
  syncKeyboardSkinUI();
  void applyKeyboardSkinOp(layoutId, { type: 'select', skinId }, pending);
}

/** Structural list changes await the backend so ids and ordering stay canonical. */
function applyKeyboardSkinOp(
  layoutId: string,
  op: KeyboardSkinOp,
  pending?: PendingSkinPatch,
): Promise<void> {
  if (skinOpBusy || !currentSkinLayoutAvailable()) return settingsPatchChain;
  skinOpBusy = true;
  const before = settings;
  syncKeyboardSkinUI();
  const run = async () => {
    const startEpoch = confirmedEpoch;
    try {
      const updated = await invoke<AppSettings>('set_keyboard_skin', {
        layoutId,
        op,
      });
      if (shouldAdoptFullReply(startEpoch, confirmedEpoch)) {
        confirmedSettings = updated;
        confirmedEpoch++;
      }
      settings = mergePendingSettings(confirmedSettings ?? updated);
      syncUI();
    } catch (err) {
      console.error('Failed to update keyboard skin list:', err);
      // Drop the optimistic state before the recovery read so a failed
      // selection cannot survive and keep editing the wrong skin.
      if (pending) {
        const settled = settleFailedSkinOp(
          confirmedSettings,
          before,
          pendingSkinPatches,
          pending,
          pendingSettingsPatches,
        );
        pendingSkinPatches = settled.pending;
        settings = settled.settings;
      } else {
        settings = mergePendingSettings(confirmedSettings ?? before);
      }
      syncUI();
      const epoch = confirmedEpoch;
      try {
        const committed = await invoke<AppSettings>('get_settings');
        if (shouldAcceptRecovery(epoch, confirmedEpoch)) {
          confirmedSettings = committed;
          confirmedEpoch++;
          settings = mergePendingSettings(committed);
          syncUI();
        }
      } catch {
        // Static/browser preview has no backend to re-fetch from.
      }
    } finally {
      skinOpBusy = false;
      if (pending) {
        pendingSkinPatches = pendingSkinPatches.filter((entry) => entry !== pending);
      }
      syncKeyboardSkinUI();
    }
  };
  settingsPatchChain = settingsPatchChain.then(run, run);
  return settingsPatchChain;
}

/** Structural ops must not let an edit race into the old/soon-deleted skin. */
function setSkinEditorLocked(locked: boolean): void {
  const skinSelect = document.getElementById('kb-skin-select') as HTMLSelectElement | null;
  if (skinSelect) skinSelect.disabled = locked;
  const caseSelect = document.getElementById('kb-case-select') as HTMLSelectElement | null;
  if (caseSelect) caseSelect.disabled = locked;
  for (const part of KEYBOARD_SKIN_PARTS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-skinpart="${part}"]`);
    if (button) button.disabled = locked;
  }
  for (const part of KEYBOARD_CASE_PARTS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-casepart="${part}"]`);
    if (button) button.disabled = locked;
  }
  for (const id of [
    'kb-keycap-height',
    'kb-key-clear-all',
    'kb-key-clear',
    'kb-skin-reset',
    'kb-skin-hex',
    'kb-skin-hue',
  ]) {
    const control = document.getElementById(id) as
      | HTMLInputElement
      | HTMLButtonElement
      | null;
    if (control) control.disabled = locked;
  }
  const sv = document.getElementById('kb-skin-sv');
  if (sv) {
    sv.style.pointerEvents = locked ? 'none' : '';
    sv.tabIndex = locked ? -1 : 0;
  }
  document
    .querySelectorAll<HTMLButtonElement>('#kb-key-preview [data-preview-key]')
    .forEach((button) => {
      button.disabled = locked;
    });
}

function syncKeyboardSkinUI(): void {
  const layoutId = getKeyboardLayout(settings.keyboardLayout).baseId;
  const store = layoutKeyboardSkins(settings.keyboardSkins, layoutId);
  const activeEntry = activeKeyboardSkinEntry(settings.keyboardSkins, layoutId);
  const uiKey = `${layoutId}:${activeEntry.id}`;
  if (profileUiKey !== uiKey) {
    profileUiKey = uiKey;
    setSkinNameForm(null);
    disarmSkinDelete();
  }
  const profileSelect = document.getElementById('kb-skin-profile-select') as HTMLSelectElement | null;
  if (profileSelect) {
    const signature = `${t('menu.kb_skin_default')}\u0002${store.skins
      .map((entry) => `${entry.id}\u0000${entry.name}`)
      .join('\u0001')}`;
    if (profileSelect.dataset.signature !== signature) {
      profileSelect.dataset.signature = signature;
      profileSelect.replaceChildren();
      for (const entry of store.skins) {
        profileSelect.appendChild(new Option(skinDisplayName(entry.name), entry.id));
      }
    }
    const layoutAvailable = currentSkinLayoutAvailable();
    profileSelect.value = activeEntry.id;
    profileSelect.disabled = skinOpBusy || !layoutAvailable;
    profileSelect.title = layoutAvailable ? '' : t('menu.kb_unavailable');
  }
  const layoutAvailable = currentSkinLayoutAvailable();
  const newButton = document.getElementById('kb-skin-profile-new') as HTMLButtonElement | null;
  if (newButton) {
    newButton.disabled =
      skinOpBusy || !layoutAvailable || store.skins.length >= MAX_KEYBOARD_SKINS_PER_LAYOUT;
  }
  const copyButton = document.getElementById('kb-skin-profile-copy') as HTMLButtonElement | null;
  if (copyButton) {
    copyButton.disabled =
      skinOpBusy || !layoutAvailable || store.skins.length >= MAX_KEYBOARD_SKINS_PER_LAYOUT;
  }
  const renameButton = document.getElementById('kb-skin-profile-rename') as HTMLButtonElement | null;
  if (renameButton) renameButton.disabled = skinOpBusy || !layoutAvailable;
  const deleteButton = document.getElementById('kb-skin-profile-delete') as HTMLButtonElement | null;
  if (deleteButton) {
    const disabled = skinOpBusy || !layoutAvailable || store.skins.length <= 1;
    deleteButton.disabled = disabled;
    if (disabled && skinDeleteArmed) disarmSkinDelete();
    deleteButton.textContent = t(
      skinDeleteArmed ? 'menu.kb_skin_delete_confirm' : 'menu.kb_skin_delete',
    );
  }
  setSkinEditorLocked(skinOpBusy || !layoutAvailable);
  const skin = currentKeyboardSkin();
  const select = document.getElementById('kb-skin-select') as HTMLSelectElement | null;
  if (select) select.value = skin.preset;
  const caseSelect = document.getElementById('kb-case-select') as HTMLSelectElement | null;
  if (caseSelect) caseSelect.value = skin.casePreset;
  if (skinEditMode === 'skin' && skin.preset !== 'custom') {
    skinEditMode = skin.casePreset === 'custom' ? 'case' : 'key';
  } else if (skinEditMode === 'case' && skin.casePreset !== 'custom') {
    skinEditMode = skin.preset === 'custom' ? 'skin' : 'key';
  } else if (skinEditMode === 'key' && !selectedKeyId) {
    skinEditMode = skin.preset === 'custom' ? 'skin' : skin.casePreset === 'custom' ? 'case' : 'key';
  }
  if (skin.casePreset !== 'follow' && (skinEditPart === 'plate' || skinEditPart === 'shell')) {
    skinEditPart = 'keycap';
  }
  const editor = document.getElementById('kb-skin-editor');
  editor?.classList.toggle('hidden', skin.preset !== 'custom');
  const caseEditor = document.getElementById('kb-case-editor');
  caseEditor?.classList.toggle('hidden', skin.casePreset !== 'custom');
  for (const part of KEYBOARD_SKIN_PARTS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-skinpart="${part}"]`);
    if (!button) continue;
    button.classList.toggle(
      'hidden',
      skin.casePreset !== 'follow' && (part === 'plate' || part === 'shell'),
    );
    button.classList.toggle('active', skinEditMode === 'skin' && part === skinEditPart);
    const swatch = button.querySelector<HTMLElement>('.kb-skin-swatch');
    if (swatch) swatch.style.background = skin.custom[part];
  }
  for (const part of KEYBOARD_CASE_PARTS) {
    const button = document.querySelector<HTMLButtonElement>(`[data-casepart="${part}"]`);
    if (!button) continue;
    button.classList.toggle('active', skinEditMode === 'case' && part === caseEditPart);
    const swatch = button.querySelector<HTMLElement>('.kb-skin-swatch');
    if (swatch) swatch.style.background = caseCustomColor(skin, part);
  }
  const heightEl = document.getElementById('kb-keycap-height') as HTMLInputElement | null;
  if (heightEl) heightEl.value = String(Math.round(skin.keycapHeight * 100));
  const heightValue = document.getElementById('kb-keycap-height-value');
  if (heightValue) heightValue.textContent = `${Math.round(skin.keycapHeight * 100)}%`;
  renderKeyPreview(skin);
  const selected = document.getElementById('kb-key-selected');
  if (selected) {
    selected.textContent = selectedKeyId
      ? t('menu.kb_key_selected', { key: selectedKeyId })
      : t('menu.kb_key_none');
  }
  syncSkinPicker(skin);
}

function applyKeyboardSkinPreset(preset: string): void {
  if (!isKeyboardSkinPreset(preset)) return;
  if (preset === 'custom') skinEditMode = 'skin';
  const white = whiteKeyboardForPreset(preset);
  void applyKeyboardSkinPatch({
    preset,
    ...(white === null ? {} : { whiteKeyboard: white }),
  });
}

function applyKeyboardCasePreset(preset: string): void {
  if (!isKeyboardCasePreset(preset)) return;
  if (preset === 'custom') skinEditMode = 'case';
  void applyKeyboardSkinPatch({ casePreset: preset });
}

function commitKeyboardSkinColor(hex: string, target = captureEditTarget()): void {
  void applyKeyboardSkinPatch(targetPatch(target, hex), target.layoutId, target.skinId);
}

function commitPickedColor(
  exactHex?: string,
  target = captureEditTarget(),
  hsv = pickerHsv,
): void {
  // Hex entry commits exactly what was typed; HSV -> hex is lossy at the byte level.
  const hex = exactHex ?? hsvToHex(hsv.h, hsv.s, hsv.v);
  // Keep the picker's exact HSV position; hex -> HSV is lossy for greys.
  skinTuningTarget = targetKey(target);
  skinTuningColor = hex;
  renderSkinPicker(hsv, exactHex);
  commitKeyboardSkinColor(hex, target);
}

function resetActiveSkinTarget(): void {
  if (skinEditMode === 'skin') {
    const skin = currentKeyboardSkin();
    const custom =
      skin.casePreset === 'follow'
        ? { ...DEFAULT_KEYBOARD_SKIN_CUSTOM }
        : {
            keycap: DEFAULT_KEYBOARD_SKIN_CUSTOM.keycap,
            modifier: DEFAULT_KEYBOARD_SKIN_CUSTOM.modifier,
            accent: DEFAULT_KEYBOARD_SKIN_CUSTOM.accent,
            legend: DEFAULT_KEYBOARD_SKIN_CUSTOM.legend,
          };
    void applyKeyboardSkinPatch({ custom });
    return;
  }
  if (skinEditMode === 'case') {
    void applyKeyboardSkinPatch({
      custom: {
        shell: DEFAULT_KEYBOARD_SKIN_CUSTOM.shell,
        plate: DEFAULT_KEYBOARD_SKIN_CUSTOM.plate,
        bezel: null,
      },
    });
    return;
  }
  if (selectedKeyId) {
    void applyKeyboardSkinPatch({ keyOverrides: { [selectedKeyId]: null } });
  }
}

function syncUI(): void {
  setActiveLocale(settings.language, resolvedBackendLocale);
  applyDomTranslations();

  if (lockKbdEl) {
    lockKbdEl.textContent = isMacPlatform() ? 'Option' : 'Alt';
  }
  const macModPrefix = isMacPlatform() ? '⌥⇧' : 'Alt+Shift+';
  if (emotionHotkeysKbdEl) {
    emotionHotkeysKbdEl.textContent = `${macModPrefix}1~6`;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-emotion]').forEach((btn) => {
    const key = btn.dataset.hotkey;
    if (key) {
      btn.title = `${macModPrefix}${key}`;
    }
  });

  setToggleSwitch('sw-privacy', settings.privacyPasswordGuard !== false);
  setToggleSwitch('sw-bubbles', settings.showKeyBubbles);
  setToggleSwitch('sw-lock', settings.clickThroughLocked);
  setToggleSwitch('sw-sound', settings.soundEnabled);
  setToggleSwitch('sw-idle-purr', Boolean(settings.idlePurrEnabled));
  setToggleSwitch('sw-typing-sound', Boolean(settings.typingSoundEnabled));
  setToggleSwitch('sw-switch-animation', settings.laoWuHandover !== false);
  setToggleSwitch('sw-emotion-hotkeys', settings.expressionHotkeys !== false);
  setToggleSwitch('sw-top', settings.alwaysOnTop);
  setToggleSwitch('sw-yield-fullscreen', Boolean(settings.yieldOnFullscreen));
  setToggleSwitch('sw-autostart', settings.autostart);
  setToggleSwitch('sw-autostart-admin', Boolean(settings.autostart && settings.autostartAdmin));
  renderPauseHotkeyUI();
  if (autostartAdminWrapEl) {
    autostartAdminWrapEl.classList.toggle('hidden', !adminStatus.supported);
  }
  syncPetRuntimeUI();
  syncDisplaySelectorUI();
  setToggleSwitch('sw-mcp', settings.mcpEnabled);
  setToggleSwitch('sw-obs', Boolean(settings.obsEnabled));
  setToggleSwitch('sw-obs-hide', Boolean(settings.obsEnabled && settings.obsHidePet));
  setToggleSwitch('sw-live', Boolean(settings.liveCaptureEnabled));
  setToggleSwitch('sw-live-hide', Boolean(settings.liveCaptureEnabled && settings.liveHidePet));

  if (btnHeaderLockEl) {
    btnHeaderLockEl.classList.toggle('is-locked', settings.clickThroughLocked);
    btnHeaderLockEl.setAttribute('aria-pressed', settings.clickThroughLocked ? 'true' : 'false');
  }

  const adminText = t(adminStatus.elevated ? 'menu.admin_ready' : 'menu.admin_restart');
  const macDiagText = t('menu.mac_input_diag');
  const waylandDiagText = t('menu.wayland_input_hint');
  const showWaylandDiag = !adminStatus.supported && !adminStatus.macInputDiag && Boolean(adminStatus.linuxWaylandInputHint);
  const showHeaderShield = adminStatus.supported || Boolean(adminStatus.macInputDiag) || showWaylandDiag;
  if (btnHeaderAdminEl) {
    btnHeaderAdminEl.classList.toggle('hidden', !showHeaderShield);
    btnHeaderAdminEl.classList.toggle('is-elevated', adminStatus.supported && adminStatus.elevated);
    btnHeaderAdminEl.disabled = adminStatus.supported && adminStatus.elevated;
    btnHeaderAdminEl.dataset.action = adminStatus.supported
      ? 'restart-admin'
      : adminStatus.macInputDiag
        ? 'mac-input-diag'
        : 'wayland-input-hint';
    const headerTip = adminStatus.supported
      ? adminText
      : adminStatus.macInputDiag
        ? macDiagText
        : waylandDiagText;
    btnHeaderAdminEl.title = headerTip;
    btnHeaderAdminEl.setAttribute('aria-label', headerTip);
  }
  if (btnRestartAdminEl) {
    btnRestartAdminEl.classList.toggle('hidden', !adminStatus.supported);
    btnRestartAdminEl.classList.toggle('is-elevated', adminStatus.elevated);
    btnRestartAdminEl.disabled = adminStatus.elevated;
    btnRestartAdminEl.title = adminText;
  }
  if (adminRestartLabelEl) {
    adminRestartLabelEl.textContent = adminText;
  }
  if (btnMacInputDiagEl) {
    const showDiagBtn = Boolean(adminStatus.macInputDiag) || showWaylandDiag;
    btnMacInputDiagEl.classList.toggle('hidden', !showDiagBtn);
    btnMacInputDiagEl.dataset.action = adminStatus.macInputDiag ? 'mac-input-diag' : 'wayland-input-hint';
    btnMacInputDiagEl.title = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }
  if (macInputDiagLabelEl) {
    macInputDiagLabelEl.textContent = adminStatus.macInputDiag ? macDiagText : waylandDiagText;
  }

  // Conditionally reveal MCP, OBS & Live Capture bodies only when enabled
  if (mcpCardBodyEl) {
    mcpCardBodyEl.classList.toggle('hidden', !settings.mcpEnabled);
  }
  if (obsCardBodyEl) {
    obsCardBodyEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (obsPortPillEl) {
    obsPortPillEl.textContent = `:${settings.obsPort || 27421}`;
    obsPortPillEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  if (liveCardBodyEl) {
    liveCardBodyEl.classList.toggle('hidden', !settings.liveCaptureEnabled);
  }
  const liveChromaColor =
    settings.liveChromaColor === 'green' || settings.liveChromaColor === 'magenta'
      ? settings.liveChromaColor
      : 'blue';
  document.querySelectorAll<HTMLButtonElement>('[data-livechroma]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.livechroma === liveChromaColor);
  });

  const obsHint = document.getElementById('obs-copy-hint');
  if (obsHint && !obsHint.classList.contains('copied')) {
    obsHint.textContent = t('menu.obs_hint');
  }
  const mcpHint = document.getElementById('mcp-copy-hint');
  if (mcpHint && !mcpHint.classList.contains('copied')) {
    mcpHint.textContent = t('menu.copy_mcp');
  }
  const hooksHint = document.getElementById('hooks-copy-hint');
  if (hooksHint && !hooksHint.classList.contains('copied')) {
    hooksHint.textContent = t('menu.copy_hooks');
  }
  const shortcutHint = document.getElementById('shortcut-hint');
  if (shortcutHint && !shortcutHint.classList.contains('copied')) {
    shortcutHint.textContent = t('menu.desktop_shortcut_short');
  }

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }
  if (!opacitySliderDragging) {
    updateOpacitySliderVisual(settings.opacity);
  }
  if (!volumeSliderDragging) {
    updateVolumeSliderVisual(settings.soundVolume, settings.soundMuted);
  }

  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  syncDeskOptions(settings, isMacPlatform(), padUnavailable);
  syncKeyboardSkinUI();
  if (kbLayoutSelectEl) renderLayoutSelect(kbLayoutSelectEl, settings.keyboardLayout);
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const fpsCap = settings.fpsCap === 30 ? '30' : '0';
  document.querySelectorAll<HTMLButtonElement>('[data-fpscap]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fpscap === fpsCap);
  });

  const langSetting = normalizeLanguageSetting(settings.language);
  if (langSelectEl) {
    langSelectEl.value = langSetting;
  }

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  document.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
  });
  if (tailModeBadgeEl) {
    tailModeBadgeEl.textContent = t(`menu.tail_badge_${tailMode}`);
  }
  if (tailKeysCountEl) {
    tailKeysCountEl.textContent = t('menu.tail_keys_count', { count: tailIds.length });
  }
  if (btnOpenTailPickerEl) {
    btnOpenTailPickerEl.classList.toggle('hidden', tailMode !== 'custom');
  }

  const treatFlavor = normalizeTreatFlavor(settings.treatFlavor);
  document.querySelectorAll<HTMLButtonElement>('[data-treatflavor]').forEach((btn) => {
    const isActive = btn.dataset.treatflavor === treatFlavor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });
  if (treatFedBadgeEl) {
    const fedCount = typeof settings.treatFedCount === 'number' && Number.isFinite(settings.treatFedCount)
      ? Math.max(0, Math.floor(settings.treatFedCount))
      : 0;
    treatFedBadgeEl.textContent = t('menu.treat_fed_count', { count: fedCount });
    treatFedBadgeEl.classList.toggle('hidden', fedCount <= 0);
  }

  syncInteractCollapseUI();

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  const renderMode = settings.renderMode === '2d' ? '2d' : '3d';
  const collarColor =
    settings.collarColor === 'red' ||
    settings.collarColor === 'blue' ||
    settings.collarColor === 'pink' ||
    settings.collarColor === 'green'
      ? settings.collarColor
      : 'none';
  document.querySelectorAll<HTMLButtonElement>('[data-rendermode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rendermode === renderMode);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
    const isActive = btn.dataset.collar === collarColor;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const isDafeiyu = settings.catBreed === 'dafeiyu';
  const curBreedId = (settings.catBreed || 'black').trim();
  const activeTagEntry: CatNameTagEntry = resolveCatNameTagEntry(
    curBreedId,
    settings.catNameTags,
    activeCat?.name,
    activeCat?.builtin !== false,
  );
  const breedSwitched = lastSyncedTagBreed !== curBreedId;
  lastSyncedTagBreed = curBreedId;

  document.getElementById('style-card')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('render-mode-row')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('treat-card')?.classList.toggle('hidden', isDafeiyu);
  const collarRowEl = document.getElementById('collar-row');
  if (collarRowEl) {
    collarRowEl.classList.toggle('hidden', isDafeiyu);
  }
  if (nameTagSwitch) nameTagSwitch.checked = !activeTagEntry.hidden;
  if (nameTagInputEl?.parentElement) nameTagInputEl.parentElement.hidden = !!activeTagEntry.hidden;
  if (nameTagRowEl) {
    nameTagRowEl.classList.toggle('hidden', isDafeiyu);
  }
  if (
    nameTagInputEl &&
    (breedSwitched || (!nameTagComposing && document.activeElement !== nameTagInputEl))
  ) {
    nameTagInputEl.value = activeTagEntry.name;
  }
  if (nameTagClearBtnEl) {
    const displayedVal = nameTagInputEl ? nameTagInputEl.value.trim() : activeTagEntry.name;
    nameTagClearBtnEl.classList.toggle('hidden', displayedVal.length === 0);
  }
  if (nameTagMatRowEl) {
    nameTagMatRowEl.classList.toggle(
      'hidden',
      isDafeiyu || !!activeTagEntry.hidden || activeTagEntry.name.length === 0 || collarColor === 'none',
    );
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tagmat]').forEach((btn) => {
    const isActive = btn.dataset.tagmat === activeTagEntry.material;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
  });

  const headphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  document.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.headphonemode === headphoneMode);
  });
  const headphoneRowEl = document.getElementById('headphone-row');
  if (headphoneRowEl) {
    headphoneRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const tabletMode =
    settings.tabletMode === 'mouse' || settings.tabletMode === 'tablet'
      ? settings.tabletMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-tabletmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabletmode === tabletMode);
  });
  const tabletRowEl = document.getElementById('tablet-row');
  if (tabletRowEl) {
    tabletRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const gamepadMode =
    settings.gamepadMode === 'off' || settings.gamepadMode === 'on'
      ? settings.gamepadMode
      : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-gamepadmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.gamepadmode === gamepadMode);
  });

  const eyeGazeMode: 'screen' | 'window' = settings.eyeGazeMode === 'window' ? 'window' : 'screen';
  document.querySelectorAll<HTMLButtonElement>('[data-eyegazemode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.eyegazemode === eyeGazeMode);
  });
  document.getElementById('eye-gaze-row')?.classList.toggle('hidden', isDafeiyu);
  document.getElementById('eye-gaze-divider')?.classList.toggle('hidden', isDafeiyu);
  const gamepadRowEl = document.getElementById('gamepad-row');
  if (gamepadRowEl) {
    gamepadRowEl.classList.toggle('hidden', isDafeiyu);
  }

  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = formatHeaderCatName(activeCat);
    headerEl.style.color = activeCat.accentColor || '#c8f538';
  }

  if (!updateBusy) {
    renderFooterUpdateState();
  }
}

function mergePendingSettings(base: AppSettings): AppSettings {
  return replayPendingSettings(base, pendingSettingsPatches, pendingSkinPatches);
}

function applyKeyboardSkinPatch(
  patch: KeyboardSkinPatch,
  layoutId = settings.keyboardLayout,
  skinId = activeKeyboardSkinEntry(settings.keyboardSkins, layoutId).id,
): Promise<void> {
  // A structural op owns the library until it settles; late edits would bind
  // to the old/soon-deleted skin.
  if (skinOpBusy || !currentSkinLayoutAvailable()) return settingsPatchChain;
  const op: KeyboardSkinOp = { type: 'patch', skinId, patch };
  const seq = ++settingsPatchSeq;
  const before = settings;
  const entry = { layoutId, skinId, patch };
  settings = {
    ...settings,
    keyboardSkins: withKeyboardSkinPatch(settings.keyboardSkins, layoutId, skinId, patch),
  };
  pendingSkinPatches.push(entry);
  syncUI();
  const run = async () => {
    try {
      const startEpoch = confirmedEpoch;
      // Field-level write: the backend merges only these fields under its lock,
      // so unrelated settings or palette channels can never be rolled back.
      const updated = await invoke<AppSettings>('set_keyboard_skin', {
        layoutId,
        op,
      });
      confirmedSettings =
        confirmedSettings && !shouldAdoptFullReply(startEpoch, confirmedEpoch)
          ? mergeConfirmedSkin(
              confirmedSettings,
              layoutId,
              skinId,
              patch,
              updated,
            )
          : updated;
      confirmedEpoch++;
      if (seq !== settingsPatchSeq) return;
      pendingSkinPatches = pendingSkinPatches.filter((pending) => pending !== entry);
      settings = mergePendingSettings(confirmedSettings ?? updated);
      syncUI();
    } catch (err) {
      console.error('Failed to update keyboard skin:', err);
      pendingSkinPatches = pendingSkinPatches.filter((pending) => pending !== entry);
      settings = mergePendingSettings(confirmedSettings ?? before);
      syncUI();
      const epoch = confirmedEpoch;
      try {
        const committed = await invoke<AppSettings>('get_settings');
        if (shouldAcceptRecovery(epoch, confirmedEpoch)) {
          confirmedSettings = committed;
          confirmedEpoch++;
          settings = mergePendingSettings(committed);
          syncUI();
        }
      } catch {
        // Static/browser preview has no backend to re-fetch from.
      }
    } finally {
      pendingSkinPatches = pendingSkinPatches.filter((pending) => pending !== entry);
    }
  };
  settingsPatchChain = settingsPatchChain.then(run, run);
  return settingsPatchChain;
}

function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  const seq = ++settingsPatchSeq;
  // Apply optimistically so the next patch builds on this one; only the IPC
  // call is serialized so older full snapshots can never land last.
  settings = { ...settings, ...patch };
  const snapshot = settings;
  pendingSettingsPatches.push(patch);
  syncUI();
  const run = async () => {
    try {
      const startEpoch = confirmedEpoch;
      const updated = await invoke<AppSettings>('update_settings', { patch: snapshot });
      confirmedSettings =
        confirmedSettings && !shouldAdoptFullReply(startEpoch, confirmedEpoch)
          ? mergeConfirmedGeneric(confirmedSettings, patch, updated)
          : updated;
      confirmedEpoch++;
      if (seq !== settingsPatchSeq) return;
      // This reply already contains every earlier patch; later ones stay queued.
      pendingSettingsPatches = pendingSettingsPatches.filter((pending) => pending !== patch);
      settings = mergePendingSettings(confirmedSettings ?? updated);
      syncUI();
    } catch (err) {
      console.error('Failed to update settings:', err);
    } finally {
      pendingSettingsPatches = pendingSettingsPatches.filter((entry) => entry !== patch);
    }
  };
  settingsPatchChain = settingsPatchChain.then(run, run);
  return settingsPatchChain;
}

let autostartBusy = false;

async function applyAutostartMode(nextAutostart: boolean, nextAdmin: boolean): Promise<void> {
  if (autostartBusy) return;
  autostartBusy = true;
  if (swAutostartEl) swAutostartEl.disabled = true;
  if (swAutostartAdminEl) swAutostartAdminEl.disabled = true;
  try {
    const updated = await invoke<AppSettings>('set_autostart_mode', {
      autostart: nextAutostart,
      autostartAdmin: nextAutostart && nextAdmin,
    });
    settings = { ...settings, ...updated };
    syncUI();
  } catch (err) {
    // UAC cancelled or OS denied: refresh UI from honest backend state
    console.warn('Autostart mode change aborted:', err);
    syncUI();
  } finally {
    autostartBusy = false;
    if (swAutostartEl) swAutostartEl.disabled = false;
    if (swAutostartAdminEl) swAutostartAdminEl.disabled = false;
  }
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    const jsonText = await invoke<string>('get_mcp_config');
    await copyText(jsonText);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_mcp');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy MCP config:', err);
  }
}

async function copyAgentHooksConfig(): Promise<void> {
  const hint = document.getElementById('hooks-copy-hint');
  try {
    const jsonText = await invoke<string>('get_agent_hooks_config');
    await copyText(jsonText);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.copy_hooks');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy Agent hooks config:', err);
  }
}

async function copyObsUrl(): Promise<void> {
  const hint = document.getElementById('obs-copy-hint');
  try {
    if (!settings.obsEnabled) {
      await applySettingsPatch({ obsEnabled: true });
    }
    const url = await invoke<string>('get_obs_url');
    await copyText(url);
    if (hint) {
      hint.textContent = t('menu.copied_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.classList.remove('copied');
        hint.textContent = t('menu.obs_hint');
      }, 2000);
    }
  } catch (err) {
    console.error('Failed to copy OBS url:', err);
  }
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = t('menu.created_hint');
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create shortcut:', err);
    if (hint) {
      hint.textContent = '✕';
      setTimeout(() => {
        hint.textContent = t('menu.desktop_shortcut_short');
      }, 1800);
    }
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  if (cachedUpdateInfo?.hasUpdate) {
    if (cachedUpdateInfo.downloadUrl) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
      closeMenu();
      try {
        await invoke('install_update', { info: cachedUpdateInfo });
      } catch {
        updateBusy = false;
        renderFooterUpdateState();
      }
      return;
    }
    if (cachedUpdateInfo.releaseUrl) {
      void invoke('open_release_page', { url: cachedUpdateInfo.releaseUrl });
      closeMenu();
      return;
    }
  }

  updateBusy = true;
  renderFooterUpdateState(t('menu.checking_short'), false);
  try {
    const info = await invoke<UpdateInfo>('check_for_update');
    updateBusy = false;
    if (info.hasUpdate) {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`⬆ ${t('menu.update_ready', { ver: info.latestVersion })}`, true);
    } else {
      cachedUpdateInfo = info;
      renderFooterUpdateState(`✓ v${info.currentVersion}`, false);
      setTimeout(() => {
        renderFooterUpdateState();
      }, 2200);
    }
  } catch {
    updateBusy = false;
    renderFooterUpdateState('⚠ Retry', false);
    setTimeout(() => {
      renderFooterUpdateState();
    }, 2200);
  }
}

async function bootstrap(): Promise<void> {
  if (!isWindowsPlatform()) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.classList.add('hidden');
    const actionRow = document.getElementById('sys-action-row');
    if (actionRow) actionRow.classList.add('single-action');
  }

  let resolveInitReady!: () => void;
  const initReadyPromise = new Promise<void>((resolve) => {
    resolveInitReady = resolve;
  });

  // Register menu click delegation immediately so fast clicks right after side-menu
  // recreation (post 25s idle destroy) are queued behind initial IPC load rather than dropped.
  menuEl.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.tab;
      if (next === 'appearance' || next === 'interact' || next === 'system') {
        switchTab(next);
      }
      return;
    }

    const collapseBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-collapse-toggle]');
    if (collapseBtn) {
      const section = collapseBtn.dataset.collapseToggle as InteractSectionId | undefined;
      if (section && section in interactCollapsed) {
        interactCollapsed[section] = !interactCollapsed[section];
        saveInteractCollapsed(interactCollapsed);
        syncInteractCollapseUI();
      }
      return;
    }

    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-emotion], [data-treatflavor], [data-breed], [data-rendermode], [data-collar], [data-tagmat], [data-headphonemode], [data-tabletmode], [data-gamepadmode], [data-eyegazemode], [data-kborient], [data-pointer], [data-tailmode], [data-fpscap], [data-livechroma]',
    );
    if (!target) return;

    void initReadyPromise.then(() => {
      const treatFlavorAttr = target.dataset.treatflavor;
      if (
        treatFlavorAttr === 'tuna' ||
        treatFlavorAttr === 'chicken' ||
        treatFlavorAttr === 'salmon' ||
        treatFlavorAttr === 'bonito'
      ) {
        void applySettingsPatch({ treatFlavor: treatFlavorAttr });
        return;
      }

      const emotionAttr = target.dataset.emotion;
      if (emotionAttr) {
        target.classList.add('is-fired');
        window.setTimeout(() => target.classList.remove('is-fired'), 180);
        void invoke('trigger_pet_emotion', { emotion: emotionAttr }).catch(() => {});
        return;
      }

      const liveChromaAttr = target.dataset.livechroma;
      if (liveChromaAttr === 'blue' || liveChromaAttr === 'green' || liveChromaAttr === 'magenta') {
        void applySettingsPatch({ liveChromaColor: liveChromaAttr });
        return;
      }

      const fpsAttr = target.dataset.fpscap;
      if (fpsAttr === '0' || fpsAttr === '30') {
        void applySettingsPatch({ fpsCap: fpsAttr === '30' ? 30 : 0 });
        return;
      }

      const headphoneAttr = target.dataset.headphonemode;
      if (headphoneAttr === 'auto' || headphoneAttr === 'on' || headphoneAttr === 'off') {
        void applySettingsPatch({ headphoneMode: headphoneAttr });
        return;
      }

      const tabletAttr = target.dataset.tabletmode;
      if (tabletAttr === 'auto' || tabletAttr === 'mouse' || tabletAttr === 'tablet') {
        void applySettingsPatch({ tabletMode: tabletAttr });
        return;
      }

      const gamepadAttr = target.dataset.gamepadmode;
      if (gamepadAttr === 'auto' || gamepadAttr === 'off' || gamepadAttr === 'on') {
        void applySettingsPatch({ gamepadMode: gamepadAttr });
        return;
      }

      const eyeGazeAttr = target.dataset.eyegazemode;
      if (eyeGazeAttr === 'screen' || eyeGazeAttr === 'window') {
        void applySettingsPatch({ eyeGazeMode: eyeGazeAttr });
        return;
      }

      const renderModeAttr = target.dataset.rendermode;
      if (renderModeAttr === '2d' || renderModeAttr === '3d') {
        void applySettingsPatch({ renderMode: renderModeAttr });
        return;
      }

      const collarAttr = target.dataset.collar;
      if (
        collarAttr === 'none' ||
        collarAttr === 'red' ||
        collarAttr === 'blue' ||
        collarAttr === 'pink' ||
        collarAttr === 'green'
      ) {
        void applySettingsPatch({ collarColor: collarAttr });
        return;
      }

      const tagMatAttr = target.dataset.tagmat;
      if (isNameTagMaterial(tagMatAttr)) {
        const curId = (settings.catBreed || 'black').trim();
        if (curId !== 'dafeiyu') {
          const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
          const curEntry = resolveCatNameTagEntry(
            curId,
            settings.catNameTags,
            activeCat?.name,
            activeCat?.builtin !== false,
          );
          void applySettingsPatch({
            catNameTags: {
              ...(settings.catNameTags ?? {}),
              [curId]: { ...curEntry, material: tagMatAttr },
            },
          });
        }
        return;
      }

      const pointer = target.dataset.pointer;
      if (pointer === 'mouse' || pointer === 'trackpad') {
        void applySettingsPatch({ trackpadEnabled: pointer === 'trackpad' });
        return;
      }



      const kbOrientAttr = target.dataset.kborient;
      if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
        void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
        return;
      }

      const tailModeAttr = target.dataset.tailmode;
      if (
        tailModeAttr === 'smart' ||
        tailModeAttr === 'custom' ||
        tailModeAttr === 'edge' ||
        tailModeAttr === 'off'
      ) {
        void applySettingsPatch({ tailKeyMode: tailModeAttr });
        return;
      }

      const breedAttr = target.dataset.breed;
      if (breedAttr) {
        if (nameTagDebounceTimer !== null) {
          window.clearTimeout(nameTagDebounceTimer);
          nameTagDebounceTimer = null;
        }
        nameTagComposing = false;
        void applySettingsPatch({ catBreed: breedAttr });
        return;
      }

      switch (target.dataset.action) {
        case 'open-layout-editor':
          void invoke('open_layout_editor').catch((error) =>
            console.error('Failed to open layout editor', error),
          );
          break;
        case 'toggle-privacy':
          void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
          break;
        case 'toggle-bubbles':
          void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
          break;
        case 'toggle-lock':
          void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
          closeMenu();
          break;
        case 'toggle-sound':
          void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
          break;
        case 'toggle-idle-purr':
          void applySettingsPatch({ idlePurrEnabled: !settings.idlePurrEnabled });
          break;
        case 'toggle-typing-sound':
          void applySettingsPatch({ typingSoundEnabled: !settings.typingSoundEnabled });
          break;
        case 'toggle-mute': {
          const curVol = normalizeVolume(settings.soundVolume);
          const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
          if (currentlyMuted) {
            const nextVol = curVol <= 0.001 ? 0.5 : curVol;
            void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
            void applySettingsPatch({ soundMuted: false, soundVolume: nextVol });
          } else {
            void invoke('preview_sound_volume', { volume: curVol, muted: true }).catch(() => {});
            void applySettingsPatch({ soundMuted: true });
          }
          break;
        }
        case 'toggle-expression-hotkeys':
          void applySettingsPatch({ expressionHotkeys: !(settings.expressionHotkeys !== false) });
          break;
        case 'toggle-top':
          void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
          break;
        case 'restore-pet-status':
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', { visible: true })
            .then((next) => {
              petRuntimeStatus = {
                ...petRuntimeStatus,
                visible: next.visible,
                pausedGuard: next.pausedGuard,
              };
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-pet-visible': {
          const currentlyVisible = petRuntimeStatus.visible && !petRuntimeStatus.pausedGuard;
          void invoke<PetRuntimeStatus>('set_pet_visible_from_menu', {
            visible: !currentlyVisible,
          })
            .then((next) => {
              petRuntimeStatus = {
                ...petRuntimeStatus,
                visible: next.visible,
                pausedGuard: next.pausedGuard,
              };
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        }
        case 'toggle-pause-guard':
          void invoke<PetRuntimeStatus>('toggle_pause_guard_from_menu')
            .then((next) => {
              petRuntimeStatus = {
                ...petRuntimeStatus,
                visible: next.visible,
                pausedGuard: next.pausedGuard,
              };
              syncPetRuntimeUI();
            })
            .catch(() => {});
          break;
        case 'toggle-yield-fullscreen':
          void applySettingsPatch({ yieldOnFullscreen: !settings.yieldOnFullscreen });
          break;
        case 'toggle-autostart':
          void applyAutostartMode(!settings.autostart, false);
          break;
        case 'toggle-autostart-admin':
          if (adminStatus.supported) {
            void applyAutostartMode(true, !(settings.autostart && settings.autostartAdmin));
          }
          break;
        case 'toggle-obs': {
          const nextObs = !settings.obsEnabled;
          void applySettingsPatch({
            obsEnabled: nextObs,
            obsHidePet: nextObs ? settings.obsHidePet : false,
          });
          break;
        }
        case 'copy-obs':
          void copyObsUrl();
          break;
        case 'toggle-obs-hide': {
          const nextHide = !settings.obsHidePet;
          void applySettingsPatch({ obsHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-live-capture': {
          const nextLive = !settings.liveCaptureEnabled;
          void applySettingsPatch({
            liveCaptureEnabled: nextLive,
            liveHidePet: nextLive ? Boolean(settings.liveHidePet) : false,
          });
          break;
        }
        case 'toggle-live-hide': {
          const nextHide = !settings.liveHidePet;
          void applySettingsPatch({ liveHidePet: nextHide });
          if (nextHide) {
            closeMenu();
          }
          break;
        }
        case 'toggle-mcp':
          void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
          break;
        case 'toggle-switch-animation':
          void applySettingsPatch({ laoWuHandover: settings.laoWuHandover === false });
          break;
        case 'copy-mcp':
          void copyMcpConfig();
          break;
        case 'copy-hooks':
          void copyAgentHooksConfig();
          break;
        case 'open-tail-picker':
          void invoke('open_tail_picker_from_menu');
          break;
        case 'feed-treat':
          void invoke('start_treat_feed_from_menu', {
            flavor: normalizeTreatFlavor(settings.treatFlavor),
          }).catch(() => {});
          break;
        case 'restart-admin':
          if (adminStatus.supported && !adminStatus.elevated) {
            closeMenu();
            void invoke('restart_as_admin').catch(() => {});
          }
          break;
        case 'mac-input-diag':
          if (adminStatus.macInputDiag) {
            closeMenu();
            void invoke('diagnose_macos_input').catch(() => {});
          }
          break;
        case 'wayland-input-hint':
          if (adminStatus.linuxWaylandInputHint) {
            const cmd = 'sudo usermod -aG input "$USER"';
            const copyPromise = navigator.clipboard?.writeText
              ? navigator.clipboard.writeText(cmd)
              : Promise.resolve().then(() => {
                  const ta = document.createElement('textarea');
                  ta.value = cmd;
                  ta.style.position = 'fixed';
                  ta.style.opacity = '0';
                  document.body.appendChild(ta);
                  ta.select();
                  document.execCommand('copy');
                  document.body.removeChild(ta);
                });
            void copyPromise.then(() => {
              if (macInputDiagLabelEl) {
                macInputDiagLabelEl.textContent = `✓ ${t('menu.copied_hint')} (${cmd})`;
                window.setTimeout(() => {
                  if (macInputDiagLabelEl && adminStatus.linuxWaylandInputHint) {
                    macInputDiagLabelEl.textContent = t('menu.wayland_input_hint');
                  }
                }, 2600);
              }
            }).catch(() => {});
          }
          break;
        case 'desktop-shortcut':
          void createDesktopShortcut();
          break;
        case 'reset-pos':
          void invoke('reset_position');
          closeMenu();
          break;
        case 'check-update':
          void triggerManualUpdateCheck();
          break;
        case 'quit':
          void invoke('quit_app');
          break;
      }
    });
  });

  if (langSelectEl) {
    langSelectEl.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ language: normalizeLanguageSetting(langSelectEl.value) });
      });
    });
  }

  if (kbLayoutSelectEl) {
    kbLayoutSelectEl.addEventListener('change', () => {
      void initReadyPromise.then(() => {
        void applySettingsPatch({ keyboardLayout: kbLayoutSelectEl.value });
      });
    });
  }

  const skinSelectEl = document.getElementById('kb-skin-select') as HTMLSelectElement | null;
  skinSelectEl?.addEventListener('change', () => {
    void initReadyPromise.then(() => applyKeyboardSkinPreset(skinSelectEl.value));
  });

  const caseSelectEl = document.getElementById('kb-case-select') as HTMLSelectElement | null;
  caseSelectEl?.addEventListener('change', () => {
    void initReadyPromise.then(() => applyKeyboardCasePreset(caseSelectEl.value));
  });

  const profileSelectEl = document.getElementById(
    'kb-skin-profile-select',
  ) as HTMLSelectElement | null;
  profileSelectEl?.addEventListener('change', () => {
    selectKeyboardSkin(profileSelectEl.value);
  });
  document.getElementById('kb-skin-profile-new')?.addEventListener('click', () => {
    setSkinNameForm('create');
  });
  document.getElementById('kb-skin-profile-copy')?.addEventListener('click', () => {
    setSkinNameForm('copy');
  });
  document.getElementById('kb-skin-profile-rename')?.addEventListener('click', () => {
    setSkinNameForm('rename');
  });
  document.getElementById('kb-skin-profile-delete')?.addEventListener('click', () => {
    deleteActiveKeyboardSkin();
  });
  const skinNameInputEl = document.getElementById(
    'kb-skin-name-input',
  ) as HTMLInputElement | null;
  skinNameInputEl?.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      submitSkinName();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setSkinNameForm(null);
    }
  });
  document.getElementById('kb-skin-name-ok')?.addEventListener('click', () => {
    submitSkinName();
  });
  document.getElementById('kb-skin-name-cancel')?.addEventListener('click', () => {
    setSkinNameForm(null);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-skinpart]').forEach((button) => {
    button.addEventListener('click', () => {
      const part = button.dataset.skinpart;
      if (!part || !KEYBOARD_SKIN_PARTS.includes(part as SkinChannel)) return;
      skinEditMode = 'skin';
      skinEditPart = part as SkinChannel;
      syncKeyboardSkinUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-casepart]').forEach((button) => {
    button.addEventListener('click', () => {
      const part = button.dataset.casepart;
      if (!part || !KEYBOARD_CASE_PARTS.includes(part as CasePart)) return;
      skinEditMode = 'case';
      caseEditPart = part as CasePart;
      syncKeyboardSkinUI();
    });
  });

  const heightEl = document.getElementById('kb-keycap-height') as HTMLInputElement | null;
  heightEl?.addEventListener('input', () => {
    const valueEl = document.getElementById('kb-keycap-height-value');
    if (valueEl) valueEl.textContent = `${heightEl.value}%`;
  });
  heightEl?.addEventListener('change', () => {
    const percent = Number(heightEl.value);
    if (!Number.isFinite(percent)) return;
    void initReadyPromise.then(() =>
      applyKeyboardSkinPatch({ keycapHeight: percent / 100 }),
    );
  });

  document.getElementById('kb-key-clear-all')?.addEventListener('click', () => {
    void initReadyPromise.then(() => applyKeyboardSkinPatch({ keyOverrides: null }));
  });
  document.getElementById('kb-key-clear')?.addEventListener('click', () => {
    if (!selectedKeyId) return;
    const keyId = selectedKeyId;
    void initReadyPromise.then(() =>
      applyKeyboardSkinPatch({ keyOverrides: { [keyId]: null } }),
    );
  });

  const skinHexEl = document.getElementById('kb-skin-hex') as HTMLInputElement | null;
  const skinSvEl = document.getElementById('kb-skin-sv');
  const skinHueEl = document.getElementById('kb-skin-hue') as HTMLInputElement | null;
  const previewSkinColor = () => renderSkinPicker(pickerHsv);
  const updateSvFromPoint = (clientX: number, clientY: number) => {
    if (!skinSvEl) return;
    const rect = skinSvEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    pickerHsv = { ...pickerHsv, s: Math.round(x * 100), v: Math.round((1 - y) * 100) };
    previewSkinColor();
  };
  let svPointer: number | null = null;
  let svTarget: SkinEditTarget | null = null;
  let svHue = 0;
  const cancelSvDrag = () => {
    svPointer = null;
    svTarget = null;
    const stored = activeEditColor(currentKeyboardSkin());
    if (stored) {
      pickerHsv = hexToHsv(stored);
      renderSkinPicker(pickerHsv, stored);
    }
  };
  const svTargetMoved = () => {
    if (!svTarget) return false;
    return targetKey(captureEditTarget()) !== targetKey(svTarget);
  };
  skinSvEl?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    svPointer = e.pointerId;
    svTarget = captureEditTarget();
    svHue = pickerHsv.h;
    skinSvEl.setPointerCapture(e.pointerId);
    updateSvFromPoint(e.clientX, e.clientY);
  });
  skinSvEl?.addEventListener('pointermove', (e) => {
    if (svPointer === null || e.pointerId !== svPointer) return;
    if (svTargetMoved()) {
      cancelSvDrag();
      return;
    }
    updateSvFromPoint(e.clientX, e.clientY);
  });
  skinSvEl?.addEventListener('pointerup', (e) => {
    if (svPointer === null || e.pointerId !== svPointer) return;
    if (svTargetMoved()) {
      cancelSvDrag();
      return;
    }
    const target = svTarget ?? captureEditTarget();
    svPointer = null;
    svTarget = null;
    updateSvFromPoint(e.clientX, e.clientY);
    const hsv = { h: svHue, s: pickerHsv.s, v: pickerHsv.v };
    void initReadyPromise.then(() => commitPickedColor(undefined, target, hsv));
  });
  skinSvEl?.addEventListener('pointercancel', (e) => {
    if (svPointer === null || e.pointerId !== svPointer) return;
    cancelSvDrag();
  });
  skinSvEl?.addEventListener('lostpointercapture', () => {
    if (svPointer !== null) cancelSvDrag();
  });
  skinSvEl?.addEventListener('keydown', (e) => {
    if (skinOpBusy) return;
    const step = e.shiftKey ? 10 : 2;
    let s = pickerHsv.s;
    let v = pickerHsv.v;
    if (e.key === 'ArrowLeft') s -= step;
    else if (e.key === 'ArrowRight') s += step;
    else if (e.key === 'ArrowUp') v += step;
    else if (e.key === 'ArrowDown') v -= step;
    else return;
    e.preventDefault();
    pickerHsv = {
      h: pickerHsv.h,
      s: Math.max(0, Math.min(100, s)),
      v: Math.max(0, Math.min(100, v)),
    };
    previewSkinColor();
    void initReadyPromise.then(() => commitPickedColor());
  });
  skinHueEl?.addEventListener('input', () => {
    const h = Number(skinHueEl.value);
    pickerHsv = { ...pickerHsv, h: Number.isFinite(h) ? Math.max(0, Math.min(359, h)) : 0 };
    previewSkinColor();
  });
  skinHueEl?.addEventListener('change', () => {
    void initReadyPromise.then(() => commitPickedColor());
  });
  skinHexEl?.addEventListener('change', () => {
    const value = skinHexEl.value.trim();
    const hex = value.startsWith('#') ? value : `#${value}`;
    if (!isHexColor(hex)) {
      const stored = activeEditColor(currentKeyboardSkin());
      if (stored) {
        pickerHsv = hexToHsv(stored);
        renderSkinPicker(pickerHsv, stored);
      }
      return;
    }
    pickerHsv = hexToHsv(hex.toLowerCase());
    skinHexEl.value = hex.toLowerCase();
    void initReadyPromise.then(() => commitPickedColor(hex.toLowerCase()));
  });
  document.getElementById('kb-skin-reset')?.addEventListener('click', () => {
    void initReadyPromise.then(() => resetActiveSkinTarget());
  });

  if (displaySelectEl) {
    displaySelectEl.addEventListener('change', () => {
      syncDisplaySelectTooltip();
      const nextId = displaySelectEl.value || null;
      void initReadyPromise.then(() =>
        invoke<DisplaySelectorState>('select_display_from_menu', { displayId: nextId })
          .then((next) => {
            displaySelectorState = next;
            syncDisplaySelectorUI();
          })
          .catch(() => {}),
      );
    });
  }

  const commitNameTagInput = (immediate: boolean) => {
    if (!nameTagInputEl) return;
    if (nameTagClearBtnEl) {
      nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
    }
    if (nameTagDebounceTimer !== null) {
      window.clearTimeout(nameTagDebounceTimer);
      nameTagDebounceTimer = null;
    }
    const flush = () => {
      nameTagDebounceTimer = null;
      const curId = (settings.catBreed || 'black').trim();
      if (curId === 'dafeiyu') return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      const clean = sanitizeTagName(nameTagInputEl.value);
      if (clean === curEntry.name) {
        return;
      }
      const curCollar =
        settings.collarColor === 'red' ||
        settings.collarColor === 'blue' ||
        settings.collarColor === 'pink' ||
        settings.collarColor === 'green'
          ? settings.collarColor
          : 'none';
      const nextTags: CatNameTagMap = {
        ...(settings.catNameTags ?? {}),
        [curId]: { ...curEntry, name: clean },
      };
      const patch: Partial<AppSettings> = { catNameTags: nextTags };
      if (clean.length > 0 && curCollar === 'none') {
        patch.collarColor = 'red';
      }
      void initReadyPromise.then(() => applySettingsPatch(patch));
    };
    if (immediate) {
      flush();
    } else {
      nameTagDebounceTimer = window.setTimeout(flush, 150);
    }
  };

  nameTagSwitch?.addEventListener('change', () => {
    const hidden = !nameTagSwitch.checked;
    void initReadyPromise.then(() => {
      const id = settings.catBreed || 'black';
      const cat = catList.find((c) => c.id === id);
      const entry = resolveCatNameTagEntry(id, settings.catNameTags, cat?.name, cat?.builtin !== false);
      return applySettingsPatch({
        catNameTags: { ...settings.catNameTags, [id]: { ...entry, hidden } },
      });
    });
  });

  if (nameTagInputEl) {
    nameTagInputEl.addEventListener('compositionstart', () => {
      nameTagComposing = true;
    });
    nameTagInputEl.addEventListener('compositionend', () => {
      nameTagComposing = false;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('input', () => {
      if (nameTagComposing) {
        if (nameTagClearBtnEl) {
          nameTagClearBtnEl.classList.toggle('hidden', nameTagInputEl.value.trim().length === 0);
        }
        return;
      }
      commitNameTagInput(false);
    });
    nameTagInputEl.addEventListener('blur', () => {
      if (nameTagComposing) return;
      const clean = sanitizeTagName(nameTagInputEl.value);
      nameTagInputEl.value = clean;
      commitNameTagInput(true);
    });
    nameTagInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !nameTagComposing) {
        e.preventDefault();
        const clean = sanitizeTagName(nameTagInputEl.value);
        nameTagInputEl.value = clean;
        commitNameTagInput(true);
        nameTagInputEl.blur();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        if (!e.isComposing && !nameTagComposing) {
          nameTagInputEl.blur();
        }
      }
    });
  }

  if (nameTagClearBtnEl) {
    nameTagClearBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      nameTagComposing = false;
      if (nameTagInputEl) {
        nameTagInputEl.value = '';
      }
      const curId = (settings.catBreed || 'black').trim();
      if (curId === 'dafeiyu') return;
      const activeCat = catList.find((c) => c.id === curId) ?? catList[0];
      const curEntry = resolveCatNameTagEntry(
        curId,
        settings.catNameTags,
        activeCat?.name,
        activeCat?.builtin !== false,
      );
      void initReadyPromise.then(() =>
        applySettingsPatch({
          catNameTags: {
            ...(settings.catNameTags ?? {}),
            [curId]: { ...curEntry, name: '' },
          },
        }),
      );
    });
  }

  let inTauri = true;
  try {
    const [
      loadedSettings,
      loadedCats,
      ver,
      cachedUpd,
      resolvedLoc,
      loadedAdmin,
      loadedDisplays,
      loadedLayouts,
    ] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<string>('get_app_version'),
      invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
      invoke<string>('get_resolved_locale').catch(() => ''),
      invoke<AdminStatus>('get_admin_status').catch(() => ({ supported: false, elevated: false })),
      invoke<DisplaySelectorState>('get_display_selector_state').catch(() => ({
        supported: false,
        selectedId: null,
        displays: [],
      })),
      invoke<unknown>('get_keyboard_layouts').catch(() => null),
    ]);
    if (loadedLayouts) applyLayoutsFile(loadedLayouts);
    settings = loadedSettings;
    confirmedSettings = loadedSettings;
    confirmedEpoch++;
    adminStatus = loadedAdmin;
    // Register before the snapshot read so a renderer switch during startup cannot be lost.
    const rendererEpochBefore = rendererEpoch;
    await listen<boolean>('kuro-renderer-mode', (ev) => {
      rendererEpoch++;
      petRuntimeStatus = { ...petRuntimeStatus, renderer3d: Boolean(ev.payload) };
      syncKeyboardSkinUI();
    });
    const loadedRuntime = await invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(
      () => petRuntimeStatus,
    );
    petRuntimeStatus =
      rendererEpoch === rendererEpochBefore
        ? loadedRuntime
        : { ...loadedRuntime, renderer3d: petRuntimeStatus.renderer3d };
    displaySelectorState = loadedDisplays;
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = loadedCats;
    }
    if (ver) {
      currentAppVersion = ver;
    }
    if (cachedUpd) {
      cachedUpdateInfo = cachedUpd;
    }
    if (resolvedLoc) {
      resolvedBackendLocale = resolvedLoc;
    }
  } catch (err) {
    inTauri = false;
    console.warn('Running menu outside Tauri IPC:', err);
    // Allow static browser layout verification via ?lang=en-US&tab=system&obs=1&tail=custom
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang) {
      settings.language = qLang;
      setActiveLocale(settings.language, resolvedBackendLocale);
    }
    if (params.get('obs') === '1') settings.obsEnabled = true;
    if (params.get('live') === '1') settings.liveCaptureEnabled = true;
    if (params.get('mcp') === '0') settings.mcpEnabled = false;
    const qTail = params.get('tail');
    if (qTail === 'smart' || qTail === 'custom' || qTail === 'edge' || qTail === 'off') {
      settings.tailKeyMode = qTail;
    }
    const qBreed = params.get('breed');
    if (qBreed) settings.catBreed = qBreed;
    const qMode = params.get('mode');
    if (qMode === '2d' || qMode === '3d') settings.renderMode = qMode;
    const qCollar = params.get('collar');
    if (
      qCollar === 'none' ||
      qCollar === 'red' ||
      qCollar === 'blue' ||
      qCollar === 'pink' ||
      qCollar === 'green'
    ) {
      settings.collarColor = qCollar;
    }
    const qNameTag = params.get('nametag');
    const qTagMat = params.get('tagmat');
    if (qNameTag !== null || isNameTagMaterial(qTagMat)) {
      const targetId = (settings.catBreed || 'black').trim();
      const baseEntry = resolveCatNameTagEntry(targetId, settings.catNameTags);
      const nextName = qNameTag !== null ? sanitizeTagName(qNameTag) : baseEntry.name;
      const nextMat = isNameTagMaterial(qTagMat) ? qTagMat : baseEntry.material;
      settings.catNameTags = {
        ...(settings.catNameTags ?? {}),
        [targetId]: { name: nextName, material: nextMat },
      };
      if (nextName && settings.collarColor === 'none') {
        settings.collarColor = 'red';
      }
    }
    const qTab = params.get('tab');
    if (qTab === 'appearance' || qTab === 'interact' || qTab === 'system') activeTab = qTab;
    if (params.get('muted') === '1') settings.soundMuted = true;
    const qVol = params.get('vol');
    if (qVol !== null && Number.isFinite(Number(qVol))) {
      settings.soundVolume = normalizeVolume(Number(qVol));
    }
    if (params.get('collapsed') === '1') breedCollapsed = true;
    if (params.get('admin') === '1') adminStatus = { supported: true, elevated: false };
    const qFed = params.get('fed');
    if (qFed !== null && Number.isFinite(Number(qFed))) {
      settings.treatFedCount = Math.max(0, Math.floor(Number(qFed)));
    }
    // Populate all 7 built-in characters (+ optional ?custom=N for multi-skin layout verification outside Tauri)
    catList = [
      ...DEFAULT_BUILTIN_CATS.slice(0, 2),
      { ...DEFAULT_BUILTIN_CATS[0], id: 'orange-tabby', name: '大橘猫', emoji: '🍊', furColor: '#e89844', accentColor: '#ff9f43', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'calico', name: '三花猫', emoji: '🌸', furColor: '#fbf7f0', accentColor: '#ff7eb3', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'tuxedo', name: '奶牛猫', emoji: '🐄', furColor: '#1a1b1f', accentColor: '#d0d7de', builtin: true },
      { ...DEFAULT_BUILTIN_CATS[0], id: 'siamese', name: '暹罗猫', emoji: '☕', furColor: '#eee5d8', accentColor: '#c9a679', builtin: true },
      DEFAULT_BUILTIN_CATS[2],
    ];
    const customN = Math.max(0, Math.min(24, Number(params.get('custom') || '0') || 0));
    for (let i = 1; i <= customN; i++) {
      catList.push({
        ...DEFAULT_BUILTIN_CATS[0],
        id: `custom-pet-${i}`,
        name: `定制萌宠 ${i}`,
        emoji: i % 2 === 0 ? '🦊' : '🐯',
        furColor: i % 3 === 0 ? '#7ec8e3' : i % 3 === 1 ? '#f4a261' : '#e76f51',
        accentColor: '#c8f538',
        builtin: false,
      });
    }
  }
  await setActiveLocaleAsync(settings.language, resolvedBackendLocale);
  onLocaleLoaded(() => {
    syncUI();
    renderFooterUpdateState();
  });
  syncUI();
  renderFooterUpdateState();
  switchTab(activeTab);
  resolveInitReady();

  if (btnBreedCollapseEl) {
    btnBreedCollapseEl.addEventListener('click', (e) => {
      e.stopPropagation();
      breedCollapsed = !breedCollapsed;
      saveBreedCollapsed(breedCollapsed);
      if (!breedCollapsed) {
        shouldScrollActiveBreed = true;
      }
      renderBreedPills();
    });
  }

  if (inTauri) {
    const [isWin7, hkStatus] = await Promise.all([
      invoke<boolean>('is_win7_ulw_mode').catch(() => false),
      invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
    ]);
    if (hkStatus === 'conflict' || hkStatus === 'disabled' || hkStatus === 'active') {
      pauseHotkeyStatus = hkStatus;
    }
    if (isWin7) {
      document.documentElement.classList.add('win7-ulw-mode');
    }
    syncUI();
    if (isMacPlatform()) {
      await listen<boolean>('kuro-trackpad-unavailable', (ev) => {
        padUnavailable = ev.payload;
        syncUI();
      });
      padUnavailable = await invoke<boolean>('trackpad_unavailable').catch(() => false);
      syncUI();
    }
  }

  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeMenu());

  if (btnPauseHotkeyEl) {
    btnPauseHotkeyEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingPauseHotkey = !recordingPauseHotkey;
      renderPauseHotkeyUI();
    });
  }

  if (btnPauseHotkeyClearEl) {
    btnPauseHotkeyClearEl.addEventListener('click', (e) => {
      e.stopPropagation();
      recordingPauseHotkey = false;
      pauseHotkeyStatus = 'disabled';
      void applySettingsPatch({ pauseHotkey: '' });
      renderPauseHotkeyUI();
    });
  }

  window.addEventListener('blur', () => {
    if (recordingPauseHotkey) {
      recordingPauseHotkey = false;
      renderPauseHotkeyUI();
    }
  });

  window.addEventListener('click', (e) => {
    if (
      recordingPauseHotkey &&
      e.target instanceof Node &&
      !btnPauseHotkeyEl?.contains(e.target) &&
      !btnPauseHotkeyClearEl?.contains(e.target)
    ) {
      recordingPauseHotkey = false;
      renderPauseHotkeyUI();
    }
  });

  // Cross-platform browser accelerator blocker (macOS WKWebView & Linux WebKitGTK lack Windows SetAreBrowserAcceleratorKeysEnabled)
  window.addEventListener(
    'keydown',
    (e) => {
      if (recordingPauseHotkey) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const isReload = e.key === 'F5' || (mod && k === 'r');
      const isBrowserChrome = mod && (k === 'p' || k === 'f' || k === 'g' || k === '+' || k === '-' || k === '=' || k === '0');
      const isHistoryNav = e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
      if (isReload || isBrowserChrome || isHistoryNav) {
        e.preventDefault();
      }
    },
    true,
  );

  window.addEventListener('keydown', (e) => {
    if (recordingPauseHotkey) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        recordingPauseHotkey = false;
        renderPauseHotkeyUI();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        recordingPauseHotkey = false;
        pauseHotkeyStatus = 'disabled';
        void applySettingsPatch({ pauseHotkey: '' });
        renderPauseHotkeyUI();
        return;
      }
      const combo = normalizeKeyboardEventToPauseHotkey(e);
      if (combo) {
        recordingPauseHotkey = false;
        void applySettingsPatch({ pauseHotkey: combo });
        renderPauseHotkeyUI();
      }
      return;
    }
    if (
      e.key === 'Escape' &&
      !e.isComposing &&
      !nameTagComposing &&
      document.activeElement !== nameTagInputEl
    ) {
      closeMenu();
    }
  });

  if (scaleSliderEl) {
    scaleSliderEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    scaleSliderEl.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      updateScaleSliderVisual(nextScale);
      void invoke('preview_scale', { scale: nextScale }).catch(() => {});
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    scaleSliderEl.addEventListener('change', commitSliderScale);
    scaleSliderEl.addEventListener('pointerup', () => {
      sliderDragging = false;
    });
  }

  if (scaleValueEl) {
    scaleValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      sliderDragging = false;
      updateScaleSliderVisual(1.0);
      void applySettingsPatch({ scale: 1.0 });
    });
  }

  if (opacitySliderEl) {
    opacitySliderEl.addEventListener('pointerdown', () => {
      opacitySliderDragging = true;
    });
    opacitySliderEl.addEventListener('input', () => {
      opacitySliderDragging = true;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      updateOpacitySliderVisual(nextOpacity);
      void invoke('preview_opacity', { opacity: nextOpacity }).catch(() => {});
    });
    const commitSliderOpacity = () => {
      opacitySliderDragging = false;
      const nextOpacity = Math.max(0.2, Math.min(1.0, Number(opacitySliderEl.value) / 100));
      void applySettingsPatch({ opacity: nextOpacity });
    };
    opacitySliderEl.addEventListener('change', commitSliderOpacity);
    opacitySliderEl.addEventListener('pointerup', () => {
      opacitySliderDragging = false;
    });
  }

  if (opacityValueEl) {
    opacityValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      opacitySliderDragging = false;
      updateOpacitySliderVisual(1.0);
      void invoke('preview_opacity', { opacity: 1.0 }).catch(() => {});
      void applySettingsPatch({ opacity: 1.0 });
    });
  }

  if (volumeSliderEl) {
    volumeSliderEl.addEventListener('pointerdown', () => {
      volumeSliderDragging = true;
    });
    volumeSliderEl.addEventListener('input', () => {
      volumeSliderDragging = true;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      updateVolumeSliderVisual(nextVol, nextMuted);
      void invoke('preview_sound_volume', { volume: nextVol, muted: nextMuted }).catch(() => {});
    });
    const commitSliderVolume = () => {
      volumeSliderDragging = false;
      const nextVol = Math.max(0, Math.min(1, Number(volumeSliderEl.value) / 100));
      const nextMuted = nextVol <= 0.001;
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: nextMuted });
    };
    volumeSliderEl.addEventListener('change', commitSliderVolume);
    volumeSliderEl.addEventListener('pointerup', () => {
      volumeSliderDragging = false;
    });
  }

  if (volumeValueEl) {
    volumeValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      volumeSliderDragging = false;
      const curVol = normalizeVolume(settings.soundVolume);
      const currentlyMuted = Boolean(settings.soundMuted) || curVol <= 0.001;
      const nextVol = currentlyMuted ? (curVol <= 0.001 ? 1.0 : curVol) : 1.0;
      updateVolumeSliderVisual(nextVol, false);
      void invoke('preview_sound_volume', { volume: nextVol, muted: false }).catch(() => {});
      void applySettingsPatch({ soundVolume: nextVol, soundMuted: false });
    });
  }

  if (!inTauri) return;

  await listen<AppSettings>('kuro-settings', (ev) => {
    const prevWinDisplayId = settings.windowsDisplayId ?? null;
    const prevMacDisplayId = settings.displayId ?? null;
    confirmedSettings = ev.payload;
    confirmedEpoch++;
    settings = mergePendingSettings(ev.payload);
    const nextWinDisplayId = settings.windowsDisplayId ?? null;
    const nextMacDisplayId = settings.displayId ?? null;
    syncUI();
    if (
      prevWinDisplayId !== nextWinDisplayId ||
      prevMacDisplayId !== nextMacDisplayId
    ) {
      void invoke<DisplaySelectorState>('get_display_selector_state')
        .then((next) => {
          displaySelectorState = next;
          syncDisplaySelectorUI();
        })
        .catch(() => {});
    }
  });

  await listen<boolean>('kuro-pet-visibility', (ev) => {
    petRuntimeStatus = { ...petRuntimeStatus, visible: Boolean(ev.payload) };
    syncPetRuntimeUI();
  });

  await listen<boolean>('kuro-pause-guard', (ev) => {
    const paused = Boolean(ev.payload);
    petRuntimeStatus = {
      ...petRuntimeStatus,
      pausedGuard: paused,
      visible: paused ? false : petRuntimeStatus.visible,
    };
    syncPetRuntimeUI();
  });

  await listen<string>('kuro-pause-hotkey-status', (ev) => {
    const st = ev.payload;
    if (st === 'active' || st === 'conflict' || st === 'disabled') {
      pauseHotkeyStatus = st;
      renderPauseHotkeyUI();
    }
  });

  await listen<unknown>('kuro-layouts', (ev) => {
    applyLayoutsFile(ev.payload);
    syncUI();
  });

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = ev.payload;
      syncUI();
    }
  });

  await listen<UpdateProgressEvent>('kuro-update-status', (ev) => {
    if (ev.payload.info) {
      cachedUpdateInfo = ev.payload.info;
    }
    if (ev.payload.stage === 'available' && cachedUpdateInfo?.hasUpdate) {
      updateBusy = false;
      renderFooterUpdateState();
    } else if (
      ev.payload.stage === 'downloading' ||
      ev.payload.stage === 'verifying' ||
      ev.payload.stage === 'installing'
    ) {
      updateBusy = true;
      renderFooterUpdateState(t('menu.checking_short'), true);
    } else if (ev.payload.stage === 'up_to_date' || ev.payload.stage === 'error') {
      updateBusy = false;
      renderFooterUpdateState();
    }
  });

  await listen('kuro-menu-opened', async () => {
    try {
      const epochBeforeRefresh = confirmedEpoch;
      const rendererEpochBefore = rendererEpoch;
      const [
        latestSettings,
        latestCats,
        cachedUpd,
        resolvedLoc,
        hkStatus,
        latestRuntime,
        latestDisplays,
        latestLayouts,
      ] = await Promise.all([
        invoke<AppSettings>('get_settings'),
        invoke<CatSkinConfig[]>('get_cats'),
        invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
        invoke<string>('get_resolved_locale').catch(() => ''),
        invoke<string>('get_pause_hotkey_status').catch(() => 'active'),
        invoke<PetRuntimeStatus>('get_pet_runtime_status').catch(() => petRuntimeStatus),
        invoke<DisplaySelectorState>('get_display_selector_state').catch(
          () => displaySelectorState,
        ),
        invoke<unknown>('get_keyboard_layouts').catch(() => null),
      ]);
      if (latestLayouts) applyLayoutsFile(latestLayouts);
      if (confirmedEpoch === epochBeforeRefresh) {
        settings = mergePendingSettings(latestSettings);
        confirmedSettings = latestSettings;
        confirmedEpoch++;
      }
      petRuntimeStatus =
        rendererEpoch === rendererEpochBefore
          ? latestRuntime
          : { ...latestRuntime, renderer3d: petRuntimeStatus.renderer3d };
      displaySelectorState = latestDisplays;
      recordingPauseHotkey = false;
      nameTagComposing = false;
      if (nameTagDebounceTimer !== null) {
        window.clearTimeout(nameTagDebounceTimer);
        nameTagDebounceTimer = null;
      }
      if (hkStatus === 'active' || hkStatus === 'conflict' || hkStatus === 'disabled') {
        pauseHotkeyStatus = hkStatus;
      }
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        catList = latestCats;
      }
      if (cachedUpd) {
        cachedUpdateInfo = cachedUpd;
      }
      if (resolvedLoc) {
        resolvedBackendLocale = resolvedLoc;
      }
      profileUiKey = '';
      syncUI();
      renderFooterUpdateState();
      if (tabBodyEl) tabBodyEl.scrollTop = 0;
    } catch {}
  });
}

void bootstrap();
