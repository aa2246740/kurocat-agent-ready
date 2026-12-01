import { normalizeLayoutsFile, type CustomLayoutV1 } from './customLayout';
import {
  getKeyboardLayout,
  registerCustomLayout,
  resolveLayoutKey,
  unregisterCustomLayout,
  type KeyboardLayoutDef,
} from './keyboardLayout';

let loadedLayouts: CustomLayoutV1[] = [];
let previewBaseIds = new Set<string>();

/** False on builds without the Rust layout store (e.g. the Kylin compatibility app). */
export let customLayoutsAvailable = false;

/** Replaces the runtime custom-layout library from the Rust-owned file payload. */
export function applyLayoutsFile(raw: unknown): {
  layouts: readonly CustomLayoutV1[];
  errors: string[];
  warnings: string[];
} {
  customLayoutsAvailable = true;
  const result = normalizeLayoutsFile(raw);
  for (const old of loadedLayouts) unregisterCustomLayout(old.id);
  for (const id of previewBaseIds) unregisterCustomLayout(id);
  previewBaseIds.clear();
  loadedLayouts = result.file.layouts;
  for (const layout of loadedLayouts) registerCustomLayout(layout);
  return { layouts: loadedLayouts, errors: result.errors, warnings: result.warnings };
}

export function getCustomLayouts(): readonly CustomLayoutV1[] {
  return loadedLayouts;
}

export function findCustomLayout(id: string): CustomLayoutV1 | null {
  return loadedLayouts.find((layout) => layout.id === id) ?? null;
}

export function activeLayoutDef(layoutId: string): KeyboardLayoutDef {
  return getKeyboardLayout(resolveLayoutKey(layoutId));
}

/** Registers an unsaved editor draft; returns the effective engine cache key. */
export function previewCustomLayout(layout: CustomLayoutV1): string {
  previewBaseIds.add(layout.id);
  return registerCustomLayout(layout).id;
}

/** Drops all preview drafts and re-registers the persisted library. */
export function clearLayoutPreviews(): void {
  for (const id of previewBaseIds) unregisterCustomLayout(id);
  previewBaseIds.clear();
  for (const layout of loadedLayouts) registerCustomLayout(layout);
}

export function activeLayoutKey(layoutId: string | null | undefined): string {
  return resolveLayoutKey(layoutId);
}
