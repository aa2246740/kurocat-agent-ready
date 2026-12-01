import type { StageProfile } from './layoutMetrics';

/**
 * Preset-independent layout model.
 *
 * A layout is just an id, a name and a key table. Built-in presets add optional
 * stage/keycap data; user layouts derive everything else from their own keys.
 * Nothing here may depend on the preset registry.
 */

export const LAYOUT_SCHEMA = 1;

export const VK_NUMPAD_ENTER = 0x10d;

export interface KeySpec {
  id: string;
  label: string;
  bubble: string;
  row: number;
  rowY?: number; // exact vertical row position in key units (defaults to row)
  rowSpan?: number; // vertical span in key units (defaults to 1; 2 for Numpad + and Numpad Enter)
  uStart: number; // horizontal unit column start
  uWidth: number; // width in standard 1U key units
  accent?: 'orange' | 'mod' | 'normal';
  vkCodes: number[];
}

export interface LayoutSpec {
  schema: typeof LAYOUT_SCHEMA;
  id: string;
  name: string;
  revision: number;
  /** Descriptive provenance only; never drives sizing or validation. */
  base?: string;
  keys: KeySpec[];
}

/** A trusted built-in layout: the same spec plus optional hand-tuned stage data. */
export interface BuiltinLayoutSpec extends LayoutSpec {
  /** Overrides applied after the geometry-derived stage; custom layouts have none. */
  stage?: StageProfile;
  /** Keycap family; user layouts use the sculpted default. */
  keycaps?: 'sculpted' | 'macbook';
  /** Maps F13-F24 onto the number row (65% has no physical F-row aliases). */
  highFKeyFallback?: boolean;
}

export const quantize = (value: number): number => Math.round(value * 20) / 20;

export function deriveLayoutBounds(keys: readonly KeySpec[]): { totalUnits: number; totalRows: number } {
  let totalUnits = 0;
  let totalRows = 0;
  for (const key of keys) {
    const rowY = key.rowY ?? key.row;
    totalUnits = Math.max(totalUnits, key.uStart + key.uWidth);
    totalRows = Math.max(totalRows, rowY + (key.rowSpan ?? 1));
  }
  return {
    totalUnits: quantize(totalUnits),
    totalRows: quantize(totalRows),
  };
}
