import {
  layoutKeyboardSkins,
  mergeKeyboardSkinPatch,
  withKeyboardSkinPatch,
  withKeyboardSkinSelection,
  type KeyboardSkinLibrary,
  type KeyboardSkinPatch,
} from './keyboardSkin';

export interface PendingSkinPatch {
  layoutId: string;
  skinId: string;
  /** Field edits. Omitted for a pending selection. */
  patch?: KeyboardSkinPatch;
  /** Keeps an optimistic skin selection alive until its op settles. */
  select?: boolean;
}

export interface QueueSettings {
  keyboardSkins?: KeyboardSkinLibrary;
}

/** Replays optimistic field patches over an authoritative settings snapshot. */
export function replayPendingSettings<T extends QueueSettings>(
  base: T,
  genericPatches: readonly Partial<T>[],
  skinPatches: readonly PendingSkinPatch[],
): T {
  let next = base;
  for (const patch of genericPatches) next = { ...next, ...patch };
  for (const entry of skinPatches) {
    if (entry.select) {
      next = {
        ...next,
        keyboardSkins: withKeyboardSkinSelection(
          next.keyboardSkins,
          entry.layoutId,
          entry.skinId,
        ),
      };
    } else if (entry.patch) {
      next = {
        ...next,
        keyboardSkins: withKeyboardSkinPatch(
          next.keyboardSkins,
          entry.layoutId,
          entry.skinId,
          entry.patch,
        ),
      };
    }
  }
  return next;
}

/** Drops a rejected op, then rebuilds from the last confirmed snapshot. */
export function settleFailedSkinOp<T extends QueueSettings>(
  confirmed: T | null,
  before: T,
  pendingOps: readonly PendingSkinPatch[],
  failed: PendingSkinPatch,
  genericPatches: readonly Partial<T>[] = [],
): { settings: T; pending: PendingSkinPatch[] } {
  const pending = pendingOps.filter((entry) => entry !== failed);
  return {
    settings: replayPendingSettings(confirmed ?? before, genericPatches, pending),
    pending,
  };
}

/** A recovery read must not overwrite a confirmation that arrived while it ran. */
export function shouldAcceptRecovery(readEpoch: number, currentEpoch: number): boolean {
  return readEpoch === currentEpoch;
}

/** Records a successful skin write on the latest confirmed snapshot. */
export function mergeConfirmedSkin<T extends QueueSettings>(
  base: T,
  layoutId: string,
  skinId: string,
  patch: KeyboardSkinPatch,
  updated: T,
): T {
  const store = layoutKeyboardSkins(base.keyboardSkins, layoutId);
  const index = store.skins.findIndex((entry) => entry.id === skinId);
  const committed = updated.keyboardSkins?.[layoutId]?.skins.find(
    (entry) => entry.id === skinId,
  );
  if (index < 0 || !committed) {
    return base;
  }
  const skin = mergeKeyboardSkinPatch(store.skins[index].skin, patch);
  const committedSkin = committed.skin;
  if (patch.preset !== undefined) skin.preset = committedSkin.preset;
  if (patch.casePreset !== undefined) skin.casePreset = committedSkin.casePreset;
  if (patch.keycapHeight !== undefined) skin.keycapHeight = committedSkin.keycapHeight;
  if (patch.custom) {
    for (const key of Object.keys(patch.custom) as Array<keyof typeof patch.custom>) {
      if (key === 'bezel') skin.custom.bezel = committedSkin.custom.bezel;
      else skin.custom[key] = committedSkin.custom[key] as string;
    }
  }
  if (patch.keyOverrides !== undefined) {
    if (patch.keyOverrides === null) {
      skin.keyOverrides = { ...committedSkin.keyOverrides };
    } else {
      for (const id of Object.keys(patch.keyOverrides)) {
        const value = committedSkin.keyOverrides[id];
        if (value) skin.keyOverrides[id] = value;
        else delete skin.keyOverrides[id];
      }
    }
  }
  const skins = store.skins.slice();
  skins[index] = { ...store.skins[index], skin };
  return {
    ...base,
    keyboardSkins: { ...(base.keyboardSkins ?? {}), [layoutId]: { ...store, skins } },
  };
}

/** Records a successful generic write using the backend's committed values. */
export function mergeConfirmedGeneric<T extends QueueSettings>(
  base: T,
  patch: Partial<T>,
  updated: T,
): T {
  const next = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(patch)) {
    next[key] = (updated as Record<string, unknown>)[key];
  }
  return next as T;
}

/** Adopt the whole reply when no broadcast arrived while the write was running. */
export function shouldAdoptFullReply(startEpoch: number, currentEpoch: number): boolean {
  return startEpoch === currentEpoch;
}
