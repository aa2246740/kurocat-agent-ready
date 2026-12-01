import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEYBOARD_SKIN,
  type KeyboardSkinLibrary,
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

const LAYOUT = '65';
const OTHER_LAYOUT = '98';

interface Settings {
  keyboardSkins?: KeyboardSkinLibrary;
  keyboardLayout?: string;
  scale: number;
}

function skinLibrary(skin: KeyboardSkinSettings): KeyboardSkinLibrary {
  return {
    [LAYOUT]: {
      activeId: 'default',
      skins: [{ id: 'default', name: '', skin }],
    },
  };
}

function settings(skin: KeyboardSkinSettings, scale = 1): Settings {
  return { keyboardSkins: skinLibrary(skin), keyboardLayout: LAYOUT, scale };
}

function pending(patch: PendingSkinPatch['patch']): PendingSkinPatch {
  return { layoutId: LAYOUT, skinId: 'default', patch };
}

function selection(skinId: string): PendingSkinPatch {
  return { layoutId: LAYOUT, skinId, select: true };
}

describe('optimistic settings queue', () => {
  it('does not resurrect a failed edit when a later patch is still pending', () => {
    const confirmed = settings({
      ...DEFAULT_KEYBOARD_SKIN,
      custom: { ...DEFAULT_KEYBOARD_SKIN.custom, keycap: '#111111' },
    });
    const replayed = replayPendingSettings(confirmed, [], [pending({ keycapHeight: 1.5 })]);
    const skin = replayed.keyboardSkins?.[LAYOUT]?.skins[0].skin;
    expect(skin?.custom.keycap).toBe('#111111');
    expect(skin?.keycapHeight).toBe(1.5);
  });

  it('replays field patches in order including the per-skin finish', () => {
    const replayed = replayPendingSettings(settings(DEFAULT_KEYBOARD_SKIN, 1.25), [], [
      pending({ keyOverrides: { w: '#ff0000' } }),
      pending({ casePreset: 'silver', whiteKeyboard: true }),
    ]);
    const skin = replayed.keyboardSkins?.[LAYOUT]?.skins[0].skin;
    expect(skin?.keyOverrides.w).toBe('#ff0000');
    expect(skin?.casePreset).toBe('silver');
    expect(skin?.whiteKeyboard).toBe(true);
    expect(replayed.scale).toBe(1.25);
  });

  it('keeps an optimistic selection alive through later replies', () => {
    const base = settings(DEFAULT_KEYBOARD_SKIN);
    base.keyboardSkins![LAYOUT].skins.push({
      id: 'night',
      name: 'Night',
      skin: { ...DEFAULT_KEYBOARD_SKIN, preset: 'mechanical' },
    });
    const replayed = replayPendingSettings(base, [], [selection('night')]);
    expect(replayed.keyboardSkins?.[LAYOUT]?.activeId).toBe('night');
    expect(replayed.keyboardSkins?.[LAYOUT]?.skins[0].skin.preset).toBe('auto');
  });

  it('settles a rejected selection on the confirmed skin', () => {
    const base = settings(DEFAULT_KEYBOARD_SKIN);
    base.keyboardSkins![LAYOUT].skins.push({
      id: 'night',
      name: 'Night',
      skin: DEFAULT_KEYBOARD_SKIN,
    });
    const failed = selection('night');
    const optimistic = replayPendingSettings(base, [], [failed]);
    const settled = settleFailedSkinOp(base, optimistic, [failed], failed, [
      { keyboardLayout: OTHER_LAYOUT },
    ]);
    expect(settled.settings.keyboardLayout).toBe(OTHER_LAYOUT);
    expect(settled.settings.keyboardSkins?.[LAYOUT]?.activeId).toBe('default');
    expect(settled.pending).toHaveLength(0);
  });

  it('keeps a pending edit bound to its layout after a layout switch', () => {
    const replayed = replayPendingSettings(
      settings(DEFAULT_KEYBOARD_SKIN),
      [{ keyboardLayout: OTHER_LAYOUT }],
      [pending({ preset: 'mechanical' })],
    );
    expect(replayed.keyboardLayout).toBe(OTHER_LAYOUT);
    expect(replayed.keyboardSkins?.[LAYOUT]?.skins[0].skin.preset).toBe('mechanical');
    expect(replayed.keyboardSkins?.[OTHER_LAYOUT]).toBeUndefined();
  });

  it('drops an over-capacity patch as a whole', () => {
    const full: Record<string, string> = {};
    for (let i = 0; i < 256; i++) full[`k${i}`] = '#111111';
    const replayed = replayPendingSettings(settings({ ...DEFAULT_KEYBOARD_SKIN, keyOverrides: full }), [], [
      pending({ keyOverrides: { extra: '#333333' }, keycapHeight: 1.4 }),
    ]);
    const skin = replayed.keyboardSkins?.[LAYOUT]?.skins[0].skin;
    expect(skin?.keyOverrides.extra).toBeUndefined();
    expect(skin?.keycapHeight).toBe(1);
  });

  it('does not let a skin reply replace unrelated confirmed fields', () => {
    const confirmed = settings({
      ...DEFAULT_KEYBOARD_SKIN,
      casePreset: 'silver',
      custom: { ...DEFAULT_KEYBOARD_SKIN.custom, keycap: '#222222' },
    });
    const updated = settings({
      ...DEFAULT_KEYBOARD_SKIN,
      casePreset: 'follow',
      custom: { ...DEFAULT_KEYBOARD_SKIN.custom, keycap: '#111111' },
    });
    const merged = mergeConfirmedSkin(
      confirmed,
      LAYOUT,
      'default',
      { custom: { keycap: '#111111' } },
      updated,
    );
    const skin = merged.keyboardSkins?.[LAYOUT]?.skins[0].skin;
    expect(skin?.casePreset).toBe('silver');
    expect(skin?.custom.keycap).toBe('#111111');
  });

  it('records a generic success without clobbering a newer skin broadcast', () => {
    const confirmed = settings({
      ...DEFAULT_KEYBOARD_SKIN,
      keyOverrides: { w: '#ff0000' },
    });
    const merged = mergeConfirmedGeneric(confirmed, { scale: 1.25 }, settings(
      confirmed.keyboardSkins?.[LAYOUT]?.skins[0].skin ?? DEFAULT_KEYBOARD_SKIN,
      1.5,
    ));
    expect(merged.scale).toBe(1.5);
    expect(merged.keyboardSkins?.[LAYOUT]?.skins[0].skin.keyOverrides.w).toBe('#ff0000');
  });

  it('uses the backend-normalised value in the confirmed skin', () => {
    const confirmed = settings(DEFAULT_KEYBOARD_SKIN);
    const updated = settings({ ...DEFAULT_KEYBOARD_SKIN, keycapHeight: 1.6 });
    const merged = mergeConfirmedSkin(
      confirmed,
      LAYOUT,
      'default',
      { keycapHeight: 2 },
      updated,
    );
    expect(merged.keyboardSkins?.[LAYOUT]?.skins[0].skin.keycapHeight).toBe(1.6);
  });

  it('adopts a full reply only when no broadcast intervened', () => {
    expect(shouldAdoptFullReply(3, 3)).toBe(true);
    expect(shouldAdoptFullReply(3, 4)).toBe(false);
  });

  it('discards recovery reads superseded by a newer confirmation', () => {
    expect(shouldAcceptRecovery(4, 4)).toBe(true);
    expect(shouldAcceptRecovery(4, 5)).toBe(false);
  });
});
