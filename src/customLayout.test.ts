import { describe, expect, it } from 'vitest';
import {
  createBlankLayout,
  deriveLayoutBounds,
  hashCustomLayout,
  newCustomLayoutId,
  normalizeCustomLayout,
  normalizeLayoutsFile,
  type CustomLayoutV1,
} from './customLayout';
import {
  getPresetLayout,
  registerCustomLayout,
  resolveKeyByVk,
  type PresetLayoutId,
} from './keyboardLayout';
import { MACBOOK_LAYOUT } from './macbookLayout';
import { PRESET_NATIVE } from './builtinLayouts';

function presetCopy(id: PresetLayoutId): CustomLayoutV1 {
  return {
    schema: 1,
    id: newCustomLayoutId(),
    name: `${id} copy`,
    revision: 0,
    base: id,
    keys: getPresetLayout(id).keys,
  };
}

describe('custom layout validation', () => {
  it('derives the exact built-in bounds', () => {
    expect(deriveLayoutBounds(getPresetLayout('65').keys)).toEqual({ totalUnits: 15, totalRows: 5 });
    expect(deriveLayoutBounds(getPresetLayout('108').keys)).toEqual({ totalUnits: 22.7, totalRows: 6.25 });
    expect(getPresetLayout('65').highFKeyFallback).toBe(true);
    expect(getPresetLayout('108').highFKeyFallback).toBe(false);
  });

  it('keeps preset bounds in lockstep with the shared native stage data', () => {
    for (const id of ['65', '98', '108', 'macbook'] as const) {
      expect(deriveLayoutBounds(getPresetLayout(id).keys)).toEqual({
        totalUnits: PRESET_NATIVE[id].units,
        totalRows: PRESET_NATIVE[id].rows,
      });
    }
  });

  it('accepts the built-in MacBook key table as a custom source', () => {
    const result = normalizeCustomLayout({
      schema: 1,
      id: newCustomLayoutId(),
      name: 'mac copy',
      revision: 0,
      base: 'macbook',
      keys: MACBOOK_LAYOUT.keys,
    });
    expect(result.ok).toBe(true);
    expect(result.layout?.keys.length).toBe(MACBOOK_LAYOUT.keys.length);
    expect(deriveLayoutBounds(result.layout!.keys)).toEqual({ totalUnits: 15, totalRows: 6 });
    const labels = new Map(result.layout!.keys.map((key) => [key.id, key.label]));
    expect(labels.get('lcommand')).toBe('command');
    expect(labels.get('caps')).toBe('caps lock');
    expect(labels.get('touchid')).toBe('Touch ID');
  });

  it('starts blank layouts without a base but requires at least one key', () => {
    const blank = createBlankLayout();
    expect(blank.id).toMatch(/^u_[0-9a-f]{8}$/);
    expect(blank.keys).toEqual([]);
    expect(blank.revision).toBe(0);
    expect(blank.base).toBeUndefined();

    const rejected = normalizeCustomLayout(blank);
    expect(rejected.ok).toBe(false);
    expect(rejected.errors).toContain('layout needs at least one key');

    const keyed = normalizeCustomLayout({
      ...blank,
      keys: [{ id: 'k1', label: 'K', bubble: 'k1', row: 0, uStart: 0, uWidth: 1, vkCodes: [] }],
    });
    expect(keyed.ok).toBe(true);
    expect(keyed.layout?.base).toBeUndefined();
  });

  it('accepts both preset copies', () => {
    const a = normalizeCustomLayout(presetCopy('65'));
    const b = normalizeCustomLayout(presetCopy('108'));
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(a.layout?.keys.length).toBe(getPresetLayout('65').keys.length);
    expect(b.layout?.keys.length).toBe(getPresetLayout('108').keys.length);
  });

  it('accepts any layout id as descriptive base without coupling to presets', () => {
    const from98 = normalizeCustomLayout({ ...presetCopy('65'), base: '98' });
    expect(from98.ok).toBe(true);
    expect(from98.layout?.base).toBe('98');

    const invalid = normalizeCustomLayout({ ...presetCopy('65'), base: 'Not Valid!' });
    expect(invalid.ok).toBe(true);
    expect(invalid.layout?.base).toBeUndefined();
  });

  it('keeps previously valid short spans above the 0.25U minimum', () => {
    const result = normalizeCustomLayout({
      schema: 1,
      id: newCustomLayoutId(),
      name: 'short span',
      revision: 0,
      keys: [{ id: 'k', label: 'K', bubble: 'K', row: 0, uStart: 0.03, uWidth: 0.24, vkCodes: [0x41] }],
    });
    expect(result.ok).toBe(true);
    expect(result.layout?.keys[0].uStart).toBe(0.05);
    expect(result.layout?.keys[0].uWidth).toBe(0.25);
  });

  it('rejects overlaps, duplicate VKs, bad ids, and oversized boards', () => {
    const base = presetCopy('65');
    const overlap = {
      ...base,
      keys: [
        { id: 'a', label: 'A', bubble: 'A', row: 0, uStart: 0, uWidth: 1, vkCodes: [0x41] },
        { id: 'b', label: 'B', bubble: 'B', row: 0, uStart: 0.5, uWidth: 1, vkCodes: [0x42] },
      ],
    };
    expect(normalizeCustomLayout(overlap).ok).toBe(false);

    const duplicateVk = {
      ...base,
      keys: [
        { id: 'a', label: 'A', bubble: 'A', row: 0, uStart: 0, uWidth: 1, vkCodes: [0x41] },
        { id: 'b', label: 'B', bubble: 'B', row: 0, uStart: 1, uWidth: 1, vkCodes: [0x41] },
      ],
    };
    expect(normalizeCustomLayout(duplicateVk).ok).toBe(false);

    expect(normalizeCustomLayout({ ...base, id: 'custom' }).ok).toBe(false);

    const oversized = {
      ...base,
      keys: [{ id: 'a', label: 'A', bubble: 'A', row: 0, uStart: 24, uWidth: 2, vkCodes: [0x41] }],
    };
    expect(normalizeCustomLayout(oversized).ok).toBe(false);
  });

  it('quantizes to 0.05U and rejects non-finite coordinates', () => {
    const result = normalizeCustomLayout({
      schema: 1,
      id: newCustomLayoutId(),
      name: 'quantized',
      revision: 0,
      keys: [
        { id: 'a', label: 'A', bubble: 'A', row: 0, uStart: 0.04, rowY: 0.06, uWidth: 0.96, rowSpan: 0.97, vkCodes: [0x41] },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.layout?.keys[0].uStart).toBe(0.05);
    expect(result.layout?.keys[0].rowY).toBe(0.05);
    expect(normalizeCustomLayout({ ...presetCopy('65'), keys: [{ id: 'a', label: 'A', bubble: 'A', row: 0, uStart: Number.NaN, uWidth: 1, vkCodes: [] }] }).ok).toBe(false);
  });

  it('keeps the file reader tolerant of one bad entry', () => {
    const good = presetCopy('65');
    const bad = { ...good, id: 'nope' };
    const file = normalizeLayoutsFile({ schema: 1, layouts: [good, bad] });
    expect(file.file.layouts.length).toBe(1);
    expect(file.errors.length).toBeGreaterThan(0);
  });
});

describe('custom layout registry', () => {
  it('derives stage metrics from geometry, not from a preset id', () => {
    const withBase = normalizeCustomLayout({ ...presetCopy('98'), base: '98' });
    const withoutBase = normalizeCustomLayout({ ...presetCopy('98'), base: undefined });
    expect(withBase.ok && withoutBase.ok).toBe(true);
    const a = registerCustomLayout(withBase.layout!);
    const b = registerCustomLayout(withoutBase.layout!);
    expect(a.builtin).toBe(false);
    expect(a.metrics).toEqual(b.metrics);
    expect(a.metrics.windowW).toBe(490);
    expect(a.metrics.windowH).toBe(456);
    expect(getPresetLayout('98').metrics.windowW).toBe(480);
    expect(getPresetLayout('98').metrics.windowH).toBe(450);
  });

  it('registers a content-hashed key and resolves VKs', () => {
    const layout = normalizeCustomLayout(presetCopy('65'));
    expect(layout.ok).toBe(true);
    const def = registerCustomLayout(layout.layout!);
    expect(def.id.startsWith(`${layout.layout!.id}@`)).toBe(true);
    expect(resolveKeyByVk(0x41, def.id)?.id).toBe('a');
    expect(resolveKeyByVk(0x20, def.id)?.id).toBe('space');
    expect(resolveKeyByVk(0x70, def.id)?.id).toBe('1');
  });

  it('matches the Rust content-hash fixture', () => {
    const layout: CustomLayoutV1 = {
      schema: 1,
      id: 'u_0123abcd',
      name: 'x',
      revision: 0,
      keys: [
        { id: 'a', label: 'A', bubble: 'A', row: 0, rowY: 0, rowSpan: 1, uStart: 0, uWidth: 1, vkCodes: [0x41] },
      ],
    };
    expect(hashCustomLayout(layout)).toBe('2e66821f');
  });

  it('changes the effective key when content changes', () => {
    const layout = normalizeCustomLayout(presetCopy('65'));
    const first = registerCustomLayout(layout.layout!);
    const changed: CustomLayoutV1 = {
      ...layout.layout!,
      keys: layout.layout!.keys.map((key) =>
        key.id === 'a' ? { ...key, label: 'Ä', vkCodes: [...key.vkCodes, 0x2a] } : key,
      ),
    };
    const second = registerCustomLayout(changed);
    expect(first.id).not.toBe(second.id);
    expect(hashCustomLayout(layout.layout!)).not.toBe(hashCustomLayout(changed));
    expect(resolveKeyByVk(0x2a, second.id)?.id).toBe('a');
  });
});
