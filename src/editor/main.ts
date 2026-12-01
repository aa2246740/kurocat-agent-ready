import './editor.css';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  getCustomLayouts,
  applyLayoutsFile,
  findCustomLayout,
} from '../layoutStore';
import {
  getPresetLayout,
  isPresetLayoutId,
  type KeySpec,
  type PresetLayoutId,
} from '../keyboardLayout';
import {
  cloneKeySpec,
  createBlankLayout,
  CUSTOM_LAYOUT_LABEL_MAX,
  deriveLayoutBounds,
  hashCustomLayout,
  isSupportedLayoutVk,
  newCustomLayoutId,
  normalizeCustomLayout,
  sanitizeLayoutText,
  type CustomLayoutV1,
} from '../customLayout';
import { applyDomTranslations, setActiveLocaleAsync } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';
const board = document.getElementById('board') as unknown as SVGSVGElement;
const layoutListEl = document.getElementById('layout-list') as HTMLDivElement;
const layoutNameEl = document.getElementById('layout-name') as HTMLInputElement;
const draftMetaEl = document.getElementById('draft-meta') as HTMLDivElement;
const boardInfoEl = document.getElementById('board-info') as HTMLSpanElement;
const dirtyBadgeEl = document.getElementById('dirty-badge') as HTMLSpanElement;
const validationEl = document.getElementById('validation') as HTMLDivElement;
const keyEmptyEl = document.getElementById('key-empty') as HTMLDivElement;
const keyFormEl = document.getElementById('key-form') as HTMLDivElement;
const keyIdEl = document.getElementById('key-id') as HTMLInputElement;
const keyLabelEl = document.getElementById('key-label') as HTMLInputElement;
const keyBubbleEl = document.getElementById('key-bubble') as HTMLInputElement;
const keyAccentEl = document.getElementById('key-accent') as HTMLSelectElement;
const keyXEl = document.getElementById('key-x') as HTMLInputElement;
const keyYEl = document.getElementById('key-y') as HTMLInputElement;
const keyWEl = document.getElementById('key-w') as HTMLInputElement;
const keyHEl = document.getElementById('key-h') as HTMLInputElement;
const vkListEl = document.getElementById('vk-list') as HTMLDivElement;
const vkAddEl = document.getElementById('vk-add') as HTMLInputElement;
const recordHintEl = document.getElementById('record-hint') as HTMLParagraphElement;
const recordBtn = document.getElementById('btn-record-vk') as HTMLButtonElement;
const saveBtn = document.getElementById('btn-save') as HTMLButtonElement;
const saveApplyBtn = document.getElementById('btn-save-apply') as HTMLButtonElement;
const ioDialog = document.getElementById('io-dialog') as HTMLDialogElement;
const ioTitleEl = document.getElementById('io-title') as HTMLElement;
const ioTextEl = document.getElementById('io-text') as HTMLTextAreaElement;
const confirmDialog = document.getElementById('confirm-dialog') as HTMLDialogElement;
const confirmTextEl = document.getElementById('confirm-text') as HTMLParagraphElement;
const toastEl = document.getElementById('editor-toast') as HTMLDivElement;

let draft: CustomLayoutV1;
let selectedId: string | null = null;
let undoStack: string[] = [];
let redoStack: string[] = [];
let dirty = false;
let saving = false;
let recording = false;
let stopRecordListener: (() => void) | null = null;
let domRecordHandler: ((event: KeyboardEvent) => void) | null = null;
let previewTimer: number | null = null;
let invalidIds = new Set<string>();
let persistedRevision = 0;
let persistedHash = '';
let frozenViewBox: string | null = null;
let recordToken = 0;
let suppressDomKey = false;
let suppressKeyUp = false;
let suppressUntilKeyUp = false;
let domKeySeen = false;
let suppressedKeyCode: number | null = null;
let capturedVk: number | null = null;
let domKeyUpHandler: ((event: KeyboardEvent) => void) | null = null;

function snapshot(): string {
  return JSON.stringify(draft);
}

function setEditorBusy(busy: boolean): void {
  for (const input of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    '#key-form input, #key-form select, #key-form button, #layout-name',
  )) {
    input.disabled = busy;
  }
}

function askConfirm(message: string): Promise<boolean> {
  confirmTextEl.textContent = message;
  confirmDialog.returnValue = 'cancel';
  return new Promise((resolve) => {
    confirmDialog.onclose = () => resolve(confirmDialog.returnValue === 'ok');
    confirmDialog.showModal();
  });
}

let toastTimer: number | null = null;
function showToast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
    toastTimer = null;
  }, 5000);
}

function cloneLayout(layout: CustomLayoutV1): CustomLayoutV1 {
  return JSON.parse(JSON.stringify(layout)) as CustomLayoutV1;
}

function createDraft(presetId: PresetLayoutId): CustomLayoutV1 {
  const preset = getPresetLayout(presetId);
  return {
    schema: 1,
    id: newCustomLayoutId(),
    name: `${preset.name} custom`,
    revision: 0,
    base: presetId,
    keys: preset.keys.map(cloneKeySpec),
  };
}

/** Descriptive provenance label; `base` never drives sizing. */
function baseLabel(base: string): string {
  return isPresetLayoutId(base) ? getPresetLayout(base).name : base;
}

async function startNewDraft(make: () => CustomLayoutV1): Promise<void> {
  if (saving) return;
  if (dirty && !(await askConfirm('Discard unsaved changes?'))) return;
  stopPreview();
  draft = make();
  persistedRevision = 0;
  persistedHash = '';
  selectedId = draft.keys[0]?.id ?? null;
  undoStack = [];
  redoStack = [];
  dirty = true;
  renderAll();
}

function quantize(value: number, step = 0.05): number {
  const snapped = Math.round(value / step) * step;
  return Math.round(snapped * 20) / 20;
}

function markDirty(): void {
  dirty = true;
  dirtyBadgeEl.classList.remove('hidden');
  schedulePreview();
}

function pushHistory(before: string): void {
  if (before === snapshot()) return;
  undoStack.push(before);
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
  markDirty();
}

function withUndo(mutate: () => void): void {
  const before = snapshot();
  mutate();
  pushHistory(before);
  renderAll();
}

function undo(): void {
  if (saving) return;
  const previous = undoStack.pop();
  if (!previous) return;
  redoStack.push(snapshot());
  draft = JSON.parse(previous) as CustomLayoutV1;
  draft.revision = persistedRevision;
  if (selectedId && !draft.keys.some((key) => key.id === selectedId)) selectedId = null;
  markDirty();
  renderAll();
}

function redo(): void {
  if (saving) return;
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(snapshot());
  draft = JSON.parse(next) as CustomLayoutV1;
  draft.revision = persistedRevision;
  if (selectedId && !draft.keys.some((key) => key.id === selectedId)) selectedId = null;
  markDirty();
  renderAll();
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function computeInvalidIds(): Set<string> {
  const result = normalizeCustomLayout(draft);
  const invalid = new Set<string>();
  if (result.ok) return invalid;
  for (const error of result.errors) {
    for (const key of draft.keys) {
      if (error.includes(`"${key.id}"`) || error.includes(`'${key.id}'`)) invalid.add(key.id);
    }
  }
  return invalid;
}

function renderLayoutList(): void {
  layoutListEl.innerHTML = '';
  const customs = getCustomLayouts();
  if (customs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'meta';
    empty.textContent = 'No custom layouts yet — start blank, 65% or 108.';
    layoutListEl.appendChild(empty);
    return;
  }
  for (const layout of customs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layout-item';
    button.classList.toggle('active', layout.id === draft.id);
    const name = document.createElement('span');
    name.textContent = layout.name;
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = layout.base ? `from ${baseLabel(layout.base)}` : 'custom';
    button.append(name, kind);
    button.addEventListener('click', async () => {
      if (saving || layout.id === draft.id) return;
      if (dirty && !(await askConfirm('Discard unsaved changes?'))) return;
      const found = findCustomLayout(layout.id);
      if (!found) return;
      stopPreview();
      draft = cloneLayout(found);
      persistedRevision = draft.revision;
      persistedHash = hashCustomLayout(draft);
      selectedId = draft.keys[0]?.id ?? null;
      undoStack = [];
      redoStack = [];
      dirty = false;
      dirtyBadgeEl.classList.add('hidden');
      renderAll();
    });
    layoutListEl.appendChild(button);
  }
}

function renderBoard(): void {
  invalidIds = computeInvalidIds();
  board.innerHTML = '';
  const bounds = deriveLayoutBounds(draft.keys);
  const width = Math.max(15, Math.ceil(bounds.totalUnits + 1));
  const height = Math.max(5, Math.ceil(bounds.totalRows + 1));
  board.setAttribute('viewBox', frozenViewBox ?? `-0.5 -0.5 ${width} ${height}`);
  board.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  for (let x = 0; x <= width; x++) {
    board.appendChild(svgEl('line', { x1: x, y1: 0, x2: x, y2: height, class: 'stage-grid' }));
  }
  for (let y = 0; y <= height; y++) {
    board.appendChild(svgEl('line', { x1: 0, y1: y, x2: width, y2: y, class: 'stage-grid' }));
  }

  for (const key of draft.keys) {
    const rowY = key.rowY ?? key.row;
    const rowSpan = key.rowSpan ?? 1;
    const accent = key.accent ?? 'normal';
    const rect = svgEl('rect', {
      x: key.uStart,
      y: rowY,
      width: key.uWidth,
      height: rowSpan,
      rx: 0.06,
      class: `key-rect accent-${accent}${key.id === selectedId ? ' selected' : ''}${invalidIds.has(key.id) ? ' invalid' : ''}`,
    });
    rect.dataset.keyId = key.id;
    board.appendChild(rect);

    const label = svgEl('text', {
      x: key.uStart + key.uWidth * 0.5,
      y: rowY + rowSpan * 0.44,
      class: `key-label${accent === 'orange' ? ' on-orange' : ''}`,
    });
    label.textContent = key.label || key.id;
    board.appendChild(label);

    if (key.bubble && key.bubble !== key.label && key.uWidth >= 0.9) {
      const sub = svgEl('text', {
        x: key.uStart + key.uWidth * 0.5,
        y: rowY + rowSpan * 0.68,
        class: 'key-sub',
      });
      sub.textContent = key.bubble;
      board.appendChild(sub);
    }

    if (key.id === selectedId) {
      const handle = svgEl('rect', {
        x: key.uStart + key.uWidth - 0.28,
        y: rowY + rowSpan - 0.28,
        width: 0.24,
        height: 0.24,
        rx: 0.04,
        class: 'resize-handle',
      });
      handle.dataset.keyId = key.id;
      handle.dataset.resize = '1';
      board.appendChild(handle);
    }
  }
  boardInfoEl.textContent = `${draft.keys.length} keys · ${bounds.totalUnits.toFixed(2)}×${bounds.totalRows.toFixed(2)}U`;
}

function renderInspector(): void {
  const key = draft.keys.find((item) => item.id === selectedId);
  if (!key) {
    keyEmptyEl.classList.remove('hidden');
    keyFormEl.classList.add('hidden');
    return;
  }
  keyEmptyEl.classList.add('hidden');
  keyFormEl.classList.remove('hidden');
  keyIdEl.value = key.id;
  keyLabelEl.value = key.label;
  keyBubbleEl.value = key.bubble;
  keyAccentEl.value = key.accent ?? 'normal';
  keyXEl.value = String(key.uStart);
  keyYEl.value = String(key.rowY ?? key.row);
  keyWEl.value = String(key.uWidth);
  keyHEl.value = String(key.rowSpan ?? 1);
  vkListEl.innerHTML = '';
  for (const vk of key.vkCodes) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = `0x${vk.toString(16).toUpperCase()}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      withUndo(() => {
        key.vkCodes = key.vkCodes.filter((code) => code !== vk);
      });
    });
    chip.appendChild(remove);
    vkListEl.appendChild(chip);
  }
}

function renderValidation(): void {
  validationEl.innerHTML = '';
  const result = normalizeCustomLayout(draft);
  const rows: Array<{ text: string; kind: 'error' | 'warning' }> = [];
  for (const error of result.errors) rows.push({ text: error, kind: 'error' });
  for (const warning of result.warnings) rows.push({ text: warning, kind: 'warning' });
  if (rows.length === 0) {
    validationEl.textContent = result.ok ? '✓ Layout is valid' : '';
  } else {
    for (const row of rows) {
      const line = document.createElement('div');
      line.className = row.kind;
      line.textContent = `${row.kind === 'error' ? '✕' : '!'} ${row.text}`;
      validationEl.appendChild(line);
    }
  }
  const canSave = result.ok && !saving;
  saveBtn.disabled = !canSave;
  saveApplyBtn.disabled = !canSave;
}

function renderMeta(): void {
  const bounds = deriveLayoutBounds(draft.keys);
  layoutNameEl.value = draft.name;
  draftMetaEl.textContent = [
    `id ${draft.id}`,
    `revision ${draft.revision}`,
    `${draft.keys.length} keys`,
    `${bounds.totalUnits.toFixed(2)} × ${bounds.totalRows.toFixed(2)}U`,
    draft.base ? `base ${baseLabel(draft.base)}` : 'blank',
  ].join(' · ');
}

function renderAll(): void {
  renderLayoutList();
  renderBoard();
  renderInspector();
  renderMeta();
  renderValidation();
  dirtyBadgeEl.classList.toggle('hidden', !dirty);
}

async function saveLayout(applyAfter: boolean): Promise<void> {
  if (saving) return;
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) active.blur();
  const result = normalizeCustomLayout(draft);
  if (!result.ok || !result.layout) {
    renderValidation();
    return;
  }
  saving = true;
  setEditorBusy(true);
  saveBtn.disabled = true;
  saveApplyBtn.disabled = true;
  const submitted = snapshot();
  const submittedId = draft.id;
  try {
    const file = await invoke<unknown>('save_custom_keyboard_layout', {
      layout: result.layout,
      expectedRevision: persistedRevision > 0 ? persistedRevision : null,
      expectedHash: persistedHash || null,
    });
    if (file) applyLayoutsFile(file);
    const saved = findCustomLayout(result.layout.id);
    if (saved && draft.id === submittedId) {
      if (snapshot() === submitted) {
        draft = cloneLayout(saved);
        persistedRevision = saved.revision;
        persistedHash = hashCustomLayout(draft);
        dirty = false;
      } else {
        draft.revision = saved.revision;
        persistedRevision = saved.revision;
        persistedHash = hashCustomLayout(saved);
        dirty = true;
      }
    }
    if (applyAfter) await invoke('set_keyboard_layout', { id: result.layout.id });
    stopPreview();
    renderAll();
  } catch (error) {
    showToast(String(error));
  } finally {
    saving = false;
    setEditorBusy(false);
    renderValidation();
  }
}

function findFreeSpot(width: number, height: number): { x: number; y: number } | null {
  const overlaps = (x: number, y: number): boolean =>
    draft.keys.some((key) => {
      const rowY = key.rowY ?? key.row;
      return (
        x < key.uStart + key.uWidth - 0.001 &&
        key.uStart < x + width - 0.001 &&
        y < rowY + (key.rowSpan ?? 1) - 0.001 &&
        rowY < y + height - 0.001
      );
    });
  for (let y = 0; y <= 8 - height + 0.001; y += 0.25) {
    for (let x = 0; x <= 24 - width + 0.001; x += 0.25) {
      if (!overlaps(x, y)) return { x, y };
    }
  }
  return null;
}

function nextKeyId(): string {
  const used = new Set(draft.keys.map((key) => key.id));
  for (let i = 1; i < 1000; i++) {
    const id = `k${i}`;
    if (!used.has(id)) return id;
  }
  return newCustomLayoutId().slice(2);
}

function addKey(): void {
  if (saving) return;
  const spot = findFreeSpot(1, 1);
  if (!spot) {
    showToast('No free space on the 24×8U board.');
    return;
  }
  const id = nextKeyId();
  withUndo(() => {
    draft.keys.push({
      id,
      label: 'K',
      bubble: id,
      row: spot.y,
      rowY: spot.y,
      rowSpan: 1,
      uStart: spot.x,
      uWidth: 1,
      vkCodes: [],
    });
    selectedId = id;
  });
}

function duplicateKey(): void {
  if (saving) return;
  const key = draft.keys.find((item) => item.id === selectedId);
  if (!key) return;
  const spot = findFreeSpot(key.uWidth, key.rowSpan ?? 1);
  if (!spot) {
    showToast('No free space on the 24×8U board.');
    return;
  }
  const id = nextKeyId();
  withUndo(() => {
    const copy = cloneKeySpec(key);
    copy.id = id;
    copy.vkCodes = [];
    copy.uStart = spot.x;
    copy.rowY = spot.y;
    copy.row = Math.floor(spot.y + 0.001);
    draft.keys.push(copy);
    selectedId = id;
  });
}

function deleteKey(): void {
  if (saving || !selectedId) return;
  withUndo(() => {
    draft.keys = draft.keys.filter((key) => key.id !== selectedId);
    selectedId = null;
  });
}

function addVk(vk: number): void {
  const key = draft.keys.find((item) => item.id === selectedId);
  if (!key) return;
  if (!isSupportedLayoutVk(vk)) {
    showToast(`Unsupported VK 0x${vk.toString(16)}`);
    return;
  }
  if (key.vkCodes.includes(vk)) return;
  withUndo(() => {
    key.vkCodes = [...key.vkCodes, vk].sort((a, b) => a - b);
  });
}

function domKeyCodeForVk(vk: number): number {
  if (vk === 0x10d) return 13;
  if (vk === 0x10 || vk === 0xa0 || vk === 0xa1) return 16;
  if (vk === 0x11 || vk === 0xa2 || vk === 0xa3) return 17;
  if (vk === 0x12 || vk === 0xa4 || vk === 0xa5) return 18;
  if (vk === 0x5b) return 91;
  if (vk === 0x5c) return 92;
  if (vk === 0x5d) return 93;
  return vk;
}

function parseVk(text: string): number | null {
  const clean = text.trim();
  if (!clean) return null;
  const value = /^0x/i.test(clean) ? Number.parseInt(clean, 16) : Number.parseInt(clean, 10);
  return Number.isFinite(value) ? value : null;
}

function clearRecordingSuppression(): void {
  suppressDomKey = false;
  suppressKeyUp = false;
  suppressUntilKeyUp = false;
  suppressedKeyCode = null;
  capturedVk = null;
  if (domRecordHandler) {
    document.removeEventListener('keydown', domRecordHandler, true);
    domRecordHandler = null;
  }
  if (domKeyUpHandler) {
    document.removeEventListener('keyup', domKeyUpHandler, true);
    domKeyUpHandler = null;
  }
  stopRecordListener?.();
  stopRecordListener = null;
}

function startRecording(): void {
  if (saving) return;
  if (recording) {
    stopRecording(false);
    return;
  }
  clearRecordingSuppression();
  recording = true;
  recordBtn.textContent = 'Stop';
  recordHintEl.classList.remove('hidden');
  const token = ++recordToken;
  domKeySeen = false;
  const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  recordBtn.blur();
  if (domRecordHandler) document.removeEventListener('keydown', domRecordHandler, true);
  if (domKeyUpHandler) document.removeEventListener('keyup', domKeyUpHandler, true);
  domKeyUpHandler = (event: KeyboardEvent) => {
    if (recording || (!suppressKeyUp && !suppressUntilKeyUp)) return;
    if (suppressedKeyCode !== null && event.keyCode !== suppressedKeyCode) return;
    event.preventDefault();
    event.stopPropagation();
    suppressKeyUp = false;
    suppressUntilKeyUp = false;
    suppressDomKey = false;
    if (domKeyUpHandler) document.removeEventListener('keyup', domKeyUpHandler, true);
    domKeyUpHandler = null;
  };
  document.addEventListener('keyup', domKeyUpHandler, true);
  domRecordHandler = (event: KeyboardEvent) => {
    if (!recording) {
      if (suppressDomKey || suppressUntilKeyUp) {
        if (suppressedKeyCode === null) suppressedKeyCode = event.keyCode;
        event.preventDefault();
        event.stopPropagation();
        suppressDomKey = false;
      }
      return;
    }
    if (token !== recordToken) return;
    event.preventDefault();
    event.stopPropagation();
    domKeySeen = true;
    if (suppressedKeyCode === null) suppressedKeyCode = event.keyCode;
    if (inTauri) return; // native hook records the canonical VK
    if (event.key === 'Escape') {
      stopRecording(false);
      return;
    }
    if (event.keyCode > 0) {
      capturedVk = event.keyCode;
      addVk(event.keyCode);
      stopRecording(true);
    }
  };
  document.addEventListener('keydown', domRecordHandler, true);
  if (inTauri) {
    // The native hook emits the same VKs the pet receives (NumpadEnter is 0x10D).
    void listen<{ kind: string; vk?: number; repeat?: boolean }>('kuro-input', (event) => {
      const payload = event.payload;
      if (!recording) {
        if (
          suppressUntilKeyUp &&
          payload?.kind === 'keyUp' &&
          capturedVk !== null &&
          payload.vk === capturedVk
        ) {
          clearRecordingSuppression();
        }
        return;
      }
      if (token !== recordToken || payload?.kind !== 'keyDown' || payload.repeat) return;
      if (typeof payload.vk === 'number' && payload.vk > 0) {
        capturedVk = payload.vk;
        suppressedKeyCode = domKeyCodeForVk(payload.vk);
        addVk(payload.vk);
        stopRecording(true);
      }
    }).then((unlisten) => {
      if (!recording || token !== recordToken) unlisten();
      else stopRecordListener = unlisten;
    });
  }
}

function stopRecording(captured: boolean): void {
  if (!recording && !suppressDomKey && !suppressUntilKeyUp) return;
  recording = false;
  recordToken += 1;
  recordBtn.textContent = 'Record';
  recordHintEl.classList.add('hidden');
  if (!captured) {
    clearRecordingSuppression();
    return;
  }
  // Keep the native listener alive too: if the editor loses focus before the
  // key is released, the hook's matching keyUp still clears suppression.
  suppressDomKey = !domKeySeen;
  suppressKeyUp = true;
  suppressUntilKeyUp = true;
  window.setTimeout(() => {
    if (suppressUntilKeyUp) clearRecordingSuppression();
  }, 5000);
}

function pointToUnits(event: PointerEvent): { x: number; y: number } {
  const point = board.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const matrix = board.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };
  const local = point.matrixTransform(matrix.inverse());
  return { x: local.x, y: local.y };
}

function bindBoardDrag(): void {
  board.addEventListener('pointerdown', (event) => {
    if (recording) {
      stopRecording(false);
      return;
    }
    if (saving) return;
    const target = event.target as SVGElement;
    const keyId = target.dataset.keyId;
    if (!keyId) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) active.blur();
      selectedId = null;
      renderAll();
      return;
    }
    const key = draft.keys.find((item) => item.id === keyId);
    if (!key) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) active.blur();
    event.preventDefault();
    frozenViewBox = board.getAttribute('viewBox');
    selectedId = keyId;
    renderAll();
    const resize = target.dataset.resize === '1';
    const start = pointToUnits(event);
    const origin = {
      uStart: key.uStart,
      rowY: key.rowY ?? key.row,
      uWidth: key.uWidth,
      rowSpan: key.rowSpan ?? 1,
    };
    const before = snapshot();
    let moved = false;
    board.setPointerCapture(event.pointerId);
    const onMove = (moveEvent: PointerEvent) => {
      const point = pointToUnits(moveEvent);
      const step = moveEvent.altKey ? 0.05 : 0.25;
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      if (!moved) {
        if (Math.hypot(dx, dy) < 0.06) return;
        moved = true;
      }
      const snapDx = quantize(dx, step);
      const snapDy = quantize(dy, step);
      if (resize) {
        key.uWidth = Math.max(
          0.25,
          Math.min(24 - origin.uStart, quantize(origin.uWidth + snapDx)),
        );
        key.rowSpan = Math.max(
          0.25,
          Math.min(8 - origin.rowY, quantize(origin.rowSpan + snapDy)),
        );
      } else {
        key.uStart = Math.max(0, Math.min(24 - origin.uWidth, quantize(origin.uStart + snapDx)));
        key.rowY = Math.max(
          0,
          Math.min(8 - origin.rowSpan, quantize(origin.rowY + snapDy)),
        );
        key.row = Math.floor((key.rowY ?? 0) + 0.001);
      }
      renderBoard();
      renderInspector();
      renderMeta();
      renderValidation();
    };
    const onUp = () => {
      board.removeEventListener('pointermove', onMove);
      board.removeEventListener('pointerup', onUp);
      board.removeEventListener('pointercancel', onUp);
      frozenViewBox = null;
      if (moved) pushHistory(before);
      renderAll();
    };
    board.addEventListener('pointermove', onMove);
    board.addEventListener('pointerup', onUp);
    board.addEventListener('pointercancel', onUp);
  });
}

function bindPropertyInputs(): void {
  layoutNameEl.addEventListener('change', () => {
    withUndo(() => {
      draft.name = sanitizeLayoutText(layoutNameEl.value, 40);
    });
  });

  keyLabelEl.addEventListener('change', () => {
    const key = draft.keys.find((item) => item.id === selectedId);
    if (!key) return;
    withUndo(() => {
      key.label = sanitizeLayoutText(keyLabelEl.value, CUSTOM_LAYOUT_LABEL_MAX);
      if (!key.bubble) key.bubble = key.label || key.id;
    });
  });
  keyBubbleEl.addEventListener('change', () => {
    const key = draft.keys.find((item) => item.id === selectedId);
    if (!key) return;
    withUndo(() => {
      key.bubble = sanitizeLayoutText(keyBubbleEl.value, 12);
    });
  });
  keyAccentEl.addEventListener('change', () => {
    const key = draft.keys.find((item) => item.id === selectedId);
    if (!key) return;
    withUndo(() => {
      const value = keyAccentEl.value;
      key.accent = value === 'orange' || value === 'mod' ? value : undefined;
    });
  });

  const commitPosition = () => {
    const key = draft.keys.find((item) => item.id === selectedId);
    if (!key) return;
    const width = Math.max(0.25, Math.min(10, Number(keyWEl.value) || 1));
    const height = Math.max(0.25, Math.min(4, Number(keyHEl.value) || 1));
    const x = Math.max(0, Math.min(24 - width, Number(keyXEl.value) || 0));
    const y = Math.max(0, Math.min(8 - height, Number(keyYEl.value) || 0));
    withUndo(() => {
      key.uStart = quantize(x);
      key.uWidth = quantize(width);
      key.rowY = quantize(y);
      key.rowSpan = quantize(height);
      key.row = Math.floor(key.rowY + 0.001);
    });
  };
  for (const input of [keyXEl, keyYEl, keyWEl, keyHEl]) input.addEventListener('change', commitPosition);

  document.getElementById('btn-add-vk')?.addEventListener('click', () => {
    const vk = parseVk(vkAddEl.value);
    if (vk === null) return;
    addVk(vk);
    vkAddEl.value = '';
  });
  vkAddEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const vk = parseVk(vkAddEl.value);
      if (vk === null) return;
      addVk(vk);
      vkAddEl.value = '';
    }
  });
  recordBtn.addEventListener('click', startRecording);
}

function schedulePreview(): void {
  if (previewTimer !== null) window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(() => {
    previewTimer = null;
    const result = normalizeCustomLayout(draft);
    if (!result.ok || !result.layout) return;
    void emit('kuro-layout-preview', { layout: result.layout, preview: true });
  }, 250);
}

function stopPreview(): void {
  if (previewTimer !== null) {
    window.clearTimeout(previewTimer);
    previewTimer = null;
  }
  void emit('kuro-layout-preview', { layout: null, preview: false });
}

function openIo(mode: 'import' | 'export'): void {
  ioTitleEl.textContent = mode === 'import' ? 'Import JSON' : 'Export JSON';
  ioTextEl.value = mode === 'import' ? '' : JSON.stringify(draft, null, 2);
  (ioDialog as HTMLDialogElement & { mode?: string }).mode = mode;
  ioDialog.showModal();
}

async function applyIo(): Promise<void> {
  const mode = (ioDialog as HTMLDialogElement & { mode?: string }).mode;
  if (mode !== 'import') return;
  try {
    const raw = JSON.parse(ioTextEl.value) as unknown;
    const single =
      raw && typeof raw === 'object' && 'keys' in (raw as Record<string, unknown>)
        ? normalizeCustomLayout(raw)
        : null;
    if (!single || !single.layout) {
      showToast('Import expects a single layout object with a keys array.');
      return;
    }
    if (dirty && !(await askConfirm('Replace the current draft with the imported layout?'))) return;
    stopPreview();
    draft = {
      ...single.layout,
      id: newCustomLayoutId(),
      revision: 0,
      name: `${single.layout.name} imported`,
    };
    persistedRevision = 0;
    persistedHash = '';
    selectedId = draft.keys[0]?.id ?? null;
    undoStack = [];
    redoStack = [];
    dirty = true;
    ioDialog.close();
    renderAll();
  } catch (error) {
    showToast(`Invalid JSON: ${String(error)}`);
  }
}

function bindToolbar(): void {
  document.getElementById('btn-new-blank')?.addEventListener('click', () => {
    void startNewDraft(createBlankLayout);
  });
  document.getElementById('btn-new-65')?.addEventListener('click', () => {
    void startNewDraft(() => createDraft('65'));
  });
  document.getElementById('btn-new-108')?.addEventListener('click', () => {
    void startNewDraft(() => createDraft('108'));
  });
  document.getElementById('btn-undo')?.addEventListener('click', undo);
  document.getElementById('btn-redo')?.addEventListener('click', redo);
  document.getElementById('btn-add-key')?.addEventListener('click', addKey);
  document.getElementById('btn-duplicate-key')?.addEventListener('click', duplicateKey);
  document.getElementById('btn-delete-key')?.addEventListener('click', deleteKey);
  saveBtn.addEventListener('click', () => void saveLayout(false));
  saveApplyBtn.addEventListener('click', () => void saveLayout(true));
  document.getElementById('btn-delete-layout')?.addEventListener('click', async () => {
    if (saving) return;
    if (!findCustomLayout(draft.id)) {
      showToast('Save the layout before deleting it.');
      return;
    }
    if (!(await askConfirm(`Delete "${draft.name}"?`))) return;
    const deletedId = draft.id;
    saving = true;
    setEditorBusy(true);
    try {
      const file = await invoke<unknown>('delete_keyboard_layout', {
        id: deletedId,
        expectedRevision: persistedRevision > 0 ? persistedRevision : null,
        expectedHash: persistedHash || null,
      });
      applyLayoutsFile(file);
      stopPreview();
      if (draft.id === deletedId) {
        const customs = getCustomLayouts();
        draft = customs.length > 0 ? cloneLayout(customs[0]) : createDraft('65');
        persistedRevision = draft.revision;
        persistedHash = draft.revision > 0 ? hashCustomLayout(draft) : '';
        selectedId = draft.keys[0]?.id ?? null;
        undoStack = [];
        redoStack = [];
        dirty = false;
        dirtyBadgeEl.classList.add('hidden');
      }
      renderAll();
    } catch (error) {
      showToast(String(error));
    } finally {
      saving = false;
      setEditorBusy(false);
      renderValidation();
    }
  });
  document.getElementById('btn-import')?.addEventListener('click', () => {
    if (!saving) openIo('import');
  });
  document.getElementById('btn-export')?.addEventListener('click', () => openIo('export'));
  document.getElementById('btn-io-apply')?.addEventListener('click', () => void applyIo());
  document.getElementById('btn-io-copy')?.addEventListener('click', () => {
    void navigator.clipboard?.writeText(ioTextEl.value);
  });
  document.getElementById('btn-close')?.addEventListener('click', () => {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      void getCurrentWindow().close().catch(() => window.close());
    } else {
      window.close();
    }
  });
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    void getCurrentWindow()
    .onCloseRequested(async (event) => {
      if (saving) {
        event.preventDefault();
        return;
      }
      if (dirty && !(await askConfirm('Discard unsaved changes?'))) {
        event.preventDefault();
        return;
      }
      stopPreview();
    })
    .catch(() => undefined);
  }
}

function bindKeyboard(): void {
  document.addEventListener('keydown', (event) => {
    if (recording) {
      event.preventDefault();
      return;
    }
    if (saving || confirmDialog.open || ioDialog.open) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
      return;
    }
    const key = draft.keys.find((item) => item.id === selectedId);
    if (!key) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteKey();
      return;
    }
    const step = event.altKey ? 0.05 : 0.25;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();
    withUndo(() => {
      key.uStart = Math.max(0, Math.min(24 - key.uWidth, quantize(key.uStart + dx)));
      key.rowY = Math.max(0, Math.min(8 - (key.rowSpan ?? 1), quantize((key.rowY ?? key.row) + dy)));
      key.row = Math.floor((key.rowY ?? 0) + 0.001);
    });
  });
}

async function boot(): Promise<void> {
  let language: string | undefined;
  try {
    const settings = await invoke<{ language?: string }>('get_settings');
    language = settings?.language;
  } catch {
    // Editor also opens in a plain browser during layout work.
  }
  await setActiveLocaleAsync(language);
  applyDomTranslations();

  try {
    const payload = await invoke<unknown>('get_keyboard_layouts');
    applyLayoutsFile(payload);
  } catch {
    // No Tauri runtime: keep presets only.
  }

  const customs = getCustomLayouts();
  draft = customs.length > 0 ? cloneLayout(customs[0]) : createDraft('65');
  persistedRevision = draft.revision;
  persistedHash = draft.revision > 0 ? hashCustomLayout(draft) : '';
  selectedId = draft.keys[0]?.id ?? null;
  dirty = customs.length === 0;
  dirtyBadgeEl.classList.toggle('hidden', !dirty);

  bindToolbar();
  bindBoardDrag();
  bindPropertyInputs();
  bindKeyboard();
  renderAll();

  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    void listen<unknown>('kuro-layouts', (event) => {
      applyLayoutsFile(event.payload);
      const active = document.activeElement;
      const editing =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;
      if (!dirty && !editing && !saving && frozenViewBox === null) {
        const saved = findCustomLayout(draft.id);
        if (saved) {
          const nextHash = hashCustomLayout(saved);
          if (saved.revision !== draft.revision || nextHash !== persistedHash) {
            draft = cloneLayout(saved);
            persistedRevision = draft.revision;
            persistedHash = nextHash;
            selectedId = draft.keys.some((key) => key.id === selectedId) ? selectedId : null;
            undoStack = [];
            redoStack = [];
            renderAll();
            return;
          }
        }
      }
      renderLayoutList();
    });
  }

  window.addEventListener('beforeunload', stopPreview);
}

void boot();
