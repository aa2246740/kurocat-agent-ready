import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEYBOARD_SKIN,
  MAX_KEYBOARD_SKIN_NAME_CHARS,
  activeKeyboardSkin,
  activeKeyboardSkinEntry,
  hexToHsv,
  hsvToHex,
  layoutKeyboardSkins,
  normalizeKeyboardSkin,
  normalizeKeyboardSkinName,
  mergeKeyboardSkinPatch,
  resolveKeyAccent,
  resolveKeyPaint,
  resolveKeyboardTheme,
  whiteKeyboardForPreset,
  withKeyboardSkinPatch,
  withKeyboardSkinSelection,
} from './keyboardSkin';

const macLayout = { keycaps: 'macbook' as const };
const sculptedLayout = { keycaps: 'sculpted' as const };

describe('keyboard skin resolution', () => {
  it('keeps the legacy look for auto', () => {
    const mechanical = resolveKeyboardTheme(DEFAULT_KEYBOARD_SKIN, false, sculptedLayout);
    expect(mechanical.keyTop).toBe('#f8f8f5');
    expect(mechanical.chassis2d).toBe('#24262c');
    expect(mechanical.threeD.keyTop).toBe('#f9f8f3');
    expect(mechanical.threeD.keyTopMod).toBe('#e6e4db');
    expect(mechanical.threeD.keySide).toBe('#dad7cd');
    expect(mechanical.metallic).toBe(false);

    const black = resolveKeyboardTheme(DEFAULT_KEYBOARD_SKIN, false, macLayout);
    expect(black.keyTop).toBe('#27282c');
    expect(black.chassis2d).toBe('#a5a8b0');
    expect(black.threeD.keySide).toBe('#18191c');
    expect(black.metallic).toBe(true);

    const white = resolveKeyboardTheme(null, true, macLayout);
    expect(white.keyTop).toBe('#f7f7f5');
    expect(white.ink).toBe('#2b3036');
    expect(white.metallic).toBe(true);
  });

  it('applies an explicit preset to every layout', () => {
    const skin = { ...DEFAULT_KEYBOARD_SKIN, preset: 'macbookWhite' as const };
    const onSculpted = resolveKeyboardTheme(skin, false, sculptedLayout);
    const onMac = resolveKeyboardTheme(skin, false, macLayout);
    expect(onSculpted.signature).toBe('preset:macbookWhite');
    expect(onMac.signature).toBe(onSculpted.signature);
    expect(resolveKeyPaint(onSculpted, { id: 'w', accent: 'orange' }, false, true).top).toBe(
      resolveKeyPaint(onMac, { id: 'w', accent: 'orange' }, false, true).top,
    );
  });

  it('resolves the exact base colours each renderer paints', () => {
    const mechanical = resolveKeyboardTheme(DEFAULT_KEYBOARD_SKIN, false, sculptedLayout);
    expect(resolveKeyPaint(mechanical, { id: 'w', accent: 'orange' }, false, false)).toEqual({
      top: '#f4a524',
      side: '#c27a10',
      ink: '#ffffff',
    });
    expect(resolveKeyPaint(mechanical, { id: 'w', accent: 'orange' }, false, true)).toEqual({
      top: '#f59b2e',
      side: '#c4741a',
      ink: '#ffffff',
    });

    const custom = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: {
          ...DEFAULT_KEYBOARD_SKIN.custom,
          accent: '#ff00aa',
          legend: '#00ff00',
        },
      },
      false,
      macLayout,
    );
    expect(resolveKeyPaint(custom, { id: 'esc' }, true, false).top).toBe('#ff00aa');
    expect(resolveKeyPaint(custom, { id: 'lcommand' }, true, false).top).toBe(custom.keyTopMod);
    expect(resolveKeyPaint(custom, { id: 'a' }, true, false).ink).toBe('#00ff00');
    expect(resolveKeyPaint(custom, { id: 'w', accent: 'orange' }, false, false).ink).toBe(
      '#00ff00',
    );
  });

  it('merges field-level editor patches onto the saved palette', () => {
    const base = {
      ...DEFAULT_KEYBOARD_SKIN,
      preset: 'custom' as const,
      custom: { ...DEFAULT_KEYBOARD_SKIN.custom, modifier: '#123456' },
    };
    const patched = mergeKeyboardSkinPatch(base, { custom: { shell: '#abcdef' } });
    expect(patched.preset).toBe('custom');
    expect(patched.custom.modifier).toBe('#123456');
    expect(patched.custom.shell).toBe('#abcdef');
    expect(mergeKeyboardSkinPatch(base, { preset: 'mechanical' }).custom.modifier).toBe('#123456');
  });

  it('drives the 3D keybed from the custom plate colour', () => {
    const base = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom', custom: { ...DEFAULT_KEYBOARD_SKIN.custom } },
      false,
      sculptedLayout,
    );
    const oneStep = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, plate: '#d4d6d2' },
      },
      false,
      sculptedLayout,
    );
    expect(oneStep.threeD.plate).not.toBe(base.threeD.plate);
    for (const index of [1, 3, 5]) {
      const before = parseInt(base.threeD.plate.slice(index, index + 2), 16);
      const after = parseInt(oneStep.threeD.plate.slice(index, index + 2), 16);
      expect(Math.abs(before - after)).toBeLessThanOrEqual(1);
    }
    const whitePlate = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, plate: '#ffffff' },
      },
      false,
      sculptedLayout,
    );
    expect(whitePlate.threeD.plate).toBe('#ffffff');
    const customCase = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        casePreset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, shell: '#999999', plate: '#ffffff' },
      },
      false,
      sculptedLayout,
    );
    expect(customCase.threeD.plate).toBe('#ffffff');
    expect(customCase.plate2d).toBe('#ffffff');
    expect(customCase.atlasSignature).toBe(whitePlate.atlasSignature);
    const changed = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, plate: '#ff0000' },
      },
      false,
      sculptedLayout,
    );
    expect(changed.threeD.plate).not.toBe(base.threeD.plate);
    expect(changed.signature).not.toBe(base.signature);
  });

  it('normalises malformed custom colours without losing valid ones', () => {
    const skin = normalizeKeyboardSkin({
      preset: 'custom',
      custom: { keycap: '#ABCDEF', modifier: 'not-a-colour', accent: 'ff0000' },
    });
    expect(skin.preset).toBe('custom');
    expect(skin.custom.keycap).toBe('#abcdef');
    expect(skin.custom.modifier).toBe('#efefeb');
    expect(skin.custom.accent).toBe('#ff0000');
    expect(skin.custom.legend).toBe('#2c2f36');
  });

  it('changes the cache signature for every custom colour', () => {
    const base = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom' },
      false,
      sculptedLayout,
    );
    const changed = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, shell: '#333333' },
      },
      false,
      sculptedLayout,
    );
    expect(changed.signature).not.toBe(base.signature);
    expect(changed.chassis2d).toBe('#333333');
  });

  it('classifies MacBook modifier and accent keys', () => {
    expect(resolveKeyAccent({ id: 'lcommand' }, true)).toBe('mod');
    expect(resolveKeyAccent({ id: 'esc' }, true)).toBe('orange');
    expect(resolveKeyAccent({ id: 'a' }, true)).toBe('base');
    expect(resolveKeyAccent({ id: 'w', accent: 'orange' }, false)).toBe('orange');
  });

  it('round-trips the custom editor HSV controls within rounding tolerance', () => {
    const hex = '#3a7bd5';
    const hsv = hexToHsv(hex);
    const roundTripped = hsvToHex(hsv.h, hsv.s, hsv.v);
    for (let i = 1; i < 7; i += 2) {
      const expected = parseInt(hex.slice(i, i + 2), 16);
      const actual = parseInt(roundTripped.slice(i, i + 2), 16);
      expect(Math.abs(expected - actual)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps light keycap colours adjustable through saturation', () => {
    const white = hexToHsv('#f8f8f5');
    expect(white.v).toBeGreaterThan(90);
    expect(white.s).toBeLessThan(10);
    const vivid = hsvToHex(white.h, 100, white.v);
    expect(vivid).not.toBe('#f8f8f5');
    expect(vivid).toBe('#f7f700');
  });

  it('maps explicit presets to the legacy white flag', () => {
    expect(whiteKeyboardForPreset('macbookWhite')).toBe(true);
    expect(whiteKeyboardForPreset('macbookBlack')).toBe(false);
    expect(whiteKeyboardForPreset('auto')).toBeNull();
  });
});

describe('case skins, per-key overrides and height', () => {
  it('applies an independent case preset', () => {
    const follow = resolveKeyboardTheme(DEFAULT_KEYBOARD_SKIN, false, sculptedLayout);
    const silver = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, casePreset: 'silver' },
      false,
      sculptedLayout,
    );
    expect(silver.chassis2d).toBe('#d5d8da');
    expect(silver.threeD.base).toBe('#a7adb1');
    expect(silver.metallic).toBe(true);
    expect(silver.metallic2d).toBe(true);
    expect(silver.signature).not.toBe(follow.signature);
    expect(silver.keyTop).toBe(follow.keyTop);
  });

  it('overrides a single key without touching its neighbours', () => {
    const theme = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, keyOverrides: { w: '#ff0000' } },
      false,
      sculptedLayout,
    );
    const w = resolveKeyPaint(theme, { id: 'w', accent: 'orange' }, false);
    const a = resolveKeyPaint(theme, { id: 'a', accent: 'orange' }, false);
    expect(w.top).toBe('#ff0000');
    expect(w.side).toBe('#d10000');
    expect(w.ink).toBe('#ffffff');
    expect(a.top).toBe('#f4a524');
    expect(theme.atlasSignature).toContain('k:w:#ff0000');
  });

  it('keeps atlas identity for case and height edits', () => {
    const base = resolveKeyboardTheme(DEFAULT_KEYBOARD_SKIN, false, sculptedLayout);
    const caseOnly = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, casePreset: 'midnight' },
      false,
      sculptedLayout,
    );
    const taller = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, keycapHeight: 1.5 },
      false,
      sculptedLayout,
    );
    expect(caseOnly.atlasSignature).toBe(base.atlasSignature);
    expect(taller.atlasSignature).toBe(base.atlasSignature);
    expect(caseOnly.signature).not.toBe(base.signature);
    expect(taller.signature).not.toBe(base.signature);
    expect(taller.keycapHeight).toBe(1.5);
  });

  it('validates the final override map at the 256-key limit', () => {
    const full: Record<string, string> = {};
    for (let i = 0; i < 256; i++) full[`k${i}`] = '#111111';
    const base = { ...DEFAULT_KEYBOARD_SKIN, keyOverrides: full };
    const replaced = mergeKeyboardSkinPatch(base, { keyOverrides: { k0: '#222222' } });
    expect(replaced.keyOverrides.k0).toBe('#222222');

    const swapped = mergeKeyboardSkinPatch(base, {
      keyOverrides: { extra: '#333333', k0: null },
    });
    expect(swapped.keyOverrides.extra).toBe('#333333');
    expect(swapped.keyOverrides.k0).toBeUndefined();
    expect(Object.keys(swapped.keyOverrides)).toHaveLength(256);

    const rejected = mergeKeyboardSkinPatch(base, {
      keyOverrides: { extra: '#333333' },
      keycapHeight: 1.4,
    });
    expect(rejected.keyOverrides.extra).toBeUndefined();
    expect(rejected.keyOverrides.k0).toBe('#111111');
    expect(rejected.keycapHeight).toBe(1);
  });

  it('ignores shell and plate edits in the custom keycap atlas identity', () => {
    const base = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom' },
      false,
      sculptedLayout,
    );
    const shellOnly = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, shell: '#999999' },
      },
      false,
      sculptedLayout,
    );
    const plateOnly = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, plate: '#eeeeee' },
      },
      false,
      sculptedLayout,
    );
    expect(shellOnly.atlasSignature).toBe(base.atlasSignature);
    expect(plateOnly.atlasSignature).toBe(base.atlasSignature);
    expect(shellOnly.signature).not.toBe(base.signature);
    expect(plateOnly.signature).not.toBe(base.signature);
  });

  it('keeps a custom-case bezel out of the follow keycap signature', () => {
    const plain = resolveKeyboardTheme(
      { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom' },
      false,
      sculptedLayout,
    );
    const withBezel = resolveKeyboardTheme(
      {
        ...DEFAULT_KEYBOARD_SKIN,
        preset: 'custom',
        custom: { ...DEFAULT_KEYBOARD_SKIN.custom, bezel: '#ff0000' },
      },
      false,
      sculptedLayout,
    );
    expect(withBezel.signature).toBe(plain.signature);
    expect(withBezel.threeD.bezel).toBe(plain.threeD.bezel);
  });

  it('clamps height and sanitises per-key overrides', () => {
    const skin = normalizeKeyboardSkin({
      keycapHeight: 9,
      casePreset: 'bogus',
      keyOverrides: { W: '#ABCDEF', 'bad id': '#123456', constructor: '#000000' },
    });
    expect(skin.keycapHeight).toBe(1.6);
    expect(skin.casePreset).toBe('follow');
    expect(skin.keyOverrides.w).toBe('#abcdef');
    expect(Object.keys(skin.keyOverrides)).toEqual(['w']);
  });

  it('supports field-level case, height and key override patches', () => {
    const base = { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom' as const };
    const patched = mergeKeyboardSkinPatch(base, {
      casePreset: 'sakura',
      keycapHeight: 1.25,
      keyOverrides: { w: '#112233', a: null },
      custom: { bezel: '#abcdef' },
    });
    expect(patched.casePreset).toBe('sakura');
    expect(patched.keycapHeight).toBe(1.25);
    expect(patched.keyOverrides.w).toBe('#112233');
    expect(patched.custom.bezel).toBe('#abcdef');
    expect(mergeKeyboardSkinPatch(patched, { keyOverrides: null }).keyOverrides).toEqual({});
    expect(mergeKeyboardSkinPatch(patched, { custom: { bezel: null } }).custom.bezel).toBeUndefined();
  });
});

describe('per-layout keyboard skin libraries', () => {
  it('stores the MacBook finish on each skin', () => {
    expect(normalizeKeyboardSkin({ whiteKeyboard: true }).whiteKeyboard).toBe(true);
    expect(normalizeKeyboardSkin({ whiteKeyboard: 'yes' }).whiteKeyboard).toBe(false);
    expect(mergeKeyboardSkinPatch(DEFAULT_KEYBOARD_SKIN, { whiteKeyboard: true }).whiteKeyboard).toBe(
      true,
    );
  });

  it('resolves each layout to its own active skin', () => {
    const library = {
      '65': {
        activeId: 'night',
        skins: [
          { id: 'default', name: '', skin: DEFAULT_KEYBOARD_SKIN },
          {
            id: 'night',
            name: 'Night',
            skin: { ...DEFAULT_KEYBOARD_SKIN, preset: 'custom' as const },
          },
        ],
      },
      '98': {
        activeId: 'default',
        skins: [
          {
            id: 'default',
            name: '',
            skin: { ...DEFAULT_KEYBOARD_SKIN, preset: 'mechanical' as const },
          },
        ],
      },
    };
    expect(activeKeyboardSkinEntry(library, '65').id).toBe('night');
    expect(activeKeyboardSkin(library, '65').preset).toBe('custom');
    expect(activeKeyboardSkin(library, '98').preset).toBe('mechanical');
    expect(activeKeyboardSkin(library, 'macbook').preset).toBe('auto');
  });

  it('patches and selects only the targeted skin', () => {
    const library = {
      '65': {
        activeId: 'default',
        skins: [
          { id: 'default', name: '', skin: DEFAULT_KEYBOARD_SKIN },
          { id: 'night', name: 'Night', skin: DEFAULT_KEYBOARD_SKIN },
        ],
      },
    };
    const patched = withKeyboardSkinPatch(library, '65', 'night', {
      custom: { keycap: '#111111' },
    });
    expect(layoutKeyboardSkins(patched, '65').skins[0].skin.custom.keycap).toBe(
      DEFAULT_KEYBOARD_SKIN.custom.keycap,
    );
    expect(layoutKeyboardSkins(patched, '65').skins[1].skin.custom.keycap).toBe('#111111');
    const selected = withKeyboardSkinSelection(patched, '65', 'night');
    expect(activeKeyboardSkinEntry(selected, '65').id).toBe('night');
  });

  it('normalizes skin names', () => {
    expect(normalizeKeyboardSkinName('  Night\n mode  ')).toBe('Night mode');
    expect(normalizeKeyboardSkinName('  a\u0000b   c  ')).toBe('ab c');
    expect(normalizeKeyboardSkinName('x'.repeat(MAX_KEYBOARD_SKIN_NAME_CHARS + 8))).toHaveLength(
      MAX_KEYBOARD_SKIN_NAME_CHARS,
    );
  });
});
