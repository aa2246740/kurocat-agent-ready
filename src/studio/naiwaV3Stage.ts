// KuroCat · Naiwa Edition V5 Studio Stage (Backwards-Compatible Export 'NaiwaV3Stage' + 'NaiwaV4Stage')
// Foundational Aesthetic & Engineering Overhaul:
// 1. Authentic IMG_7646.jpeg Gourd S-Curve Sculpt:
//    - Concave slender neck column (neck/head width ratio ~0.89, zero traffic-cone triangle walls!)
//    - Recessed sub-chin throat hollow + protruding flat duck-frog mouth groove + 2.14x spherical pot-belly!
//    - Flush-set celadon-sage eyeballs with smooth in-shader diagonal eyelid slant ('uFierceSlant') — zero ConeGeometry hair or BoxGeometry brick brows!
// 2. Plump Golden-Yellow Limbs with Soft Airbrushed Olive Mitten/Webbed Tips:
//    - 78% warm Naiwa mango-yellow limb shafts fading into olive-umbrian ONLY on the distal paw/foot tips (matching IMG_7646 1:1, zero dark spider legs!).
//    - Cozy studio keyboard proximity ('kbGroup.z = 0.80') so all 1..4-key reaches stay short, chubby, and adorable.
// 3. Ballistic 0.24s Frog-Tongue Whip-Strike + Glowing 5th-Key Seal Ring:
//    - Fast curved tongue snap on 5th-key impact followed by clean retraction + luminous pulsing seal ring on the held 5th keycap (zero frozen pink straw!).
// 4. Depth-Tested 3D WebGL GLSL Anime Awakening Shaders ('auraPlumeMesh' + 'auraFloorMesh' + 'uAwakenGlow' Fresnel Rim):
//    - Domain-warped FBM 3-band cel-shaded flame plume rendered BEHIND Naiwa via WebGL depth buffer + 3D perspective floor shockwave rings!

import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { NAIWA_V2_PALETTES, type NaiwaV2Palette } from './animeMToonShader.ts';
import { SpringScalar } from './ikRigSolver.ts';
import type { HeldKeyVisualInput, ScreenPt } from './comboFeverVfx.ts';
import {
  type ChordAssignmentResult,
  type ChordKeyTarget,
  type LimbEffectorId,
  evalCrossLeggedFootBezier,
  solveChordLimbAssignment,
} from './chordLimbAllocator.ts';

export type NaiwaFaceMode = 'cute' | 'happyArc' | 'focused' | 'limitBreak' | 'bellyLaugh';
export type KeyboardCaseTheme = 'obsidian-orange' | 'matcha-cream' | 'ice-cyber';

export interface AnsiKeyDef {
  id: string;
  label: string;
  bubble: string;
  row: number; // 0 = top row (ESC 1..0 Bksp), 4 = bottom row (Ctrl Win Alt SPACE Alt Arrows)
  uStart: number;
  uWidth: number;
  accent?: 'orange' | 'mod' | 'normal';
}

// Canonical 16.0U x 5-Row ANSI 65% Mechanical Keyboard (68 sculpted keys; every row sums to exact 16.0U!)
export const ANSI_65_KEYS: readonly AnsiKeyDef[] = [
  { id: 'ESC', label: 'ESC', bubble: 'Esc', row: 0, uStart: 0, uWidth: 1, accent: 'orange' },
  { id: '1', label: '1', bubble: '1', row: 0, uStart: 1, uWidth: 1 },
  { id: '2', label: '2', bubble: '2', row: 0, uStart: 2, uWidth: 1 },
  { id: '3', label: '3', bubble: '3', row: 0, uStart: 3, uWidth: 1 },
  { id: '4', label: '4', bubble: '4', row: 0, uStart: 4, uWidth: 1 },
  { id: '5', label: '5', bubble: '5', row: 0, uStart: 5, uWidth: 1 },
  { id: '6', label: '6', bubble: '6', row: 0, uStart: 6, uWidth: 1 },
  { id: '7', label: '7', bubble: '7', row: 0, uStart: 7, uWidth: 1 },
  { id: '8', label: '8', bubble: '8', row: 0, uStart: 8, uWidth: 1 },
  { id: '9', label: '9', bubble: '9', row: 0, uStart: 9, uWidth: 1 },
  { id: '0', label: '0', bubble: '0', row: 0, uStart: 10, uWidth: 1 },
  { id: 'MINUS', label: '-', bubble: '-', row: 0, uStart: 11, uWidth: 1 },
  { id: 'EQUAL', label: '=', bubble: '=', row: 0, uStart: 12, uWidth: 1 },
  { id: 'BACKSPACE', label: '⌫', bubble: '⌫', row: 0, uStart: 13, uWidth: 2, accent: 'mod' },
  { id: 'DEL', label: 'Del', bubble: 'Del', row: 0, uStart: 15, uWidth: 1, accent: 'mod' },

  { id: 'TAB', label: 'Tab', bubble: 'Tab', row: 1, uStart: 0, uWidth: 1.5, accent: 'mod' },
  { id: 'Q', label: 'Q', bubble: 'Q', row: 1, uStart: 1.5, uWidth: 1 },
  { id: 'W', label: 'W', bubble: 'W', row: 1, uStart: 2.5, uWidth: 1, accent: 'orange' },
  { id: 'E', label: 'E', bubble: 'E', row: 1, uStart: 3.5, uWidth: 1 },
  { id: 'R', label: 'R', bubble: 'R', row: 1, uStart: 4.5, uWidth: 1 },
  { id: 'T', label: 'T', bubble: 'T', row: 1, uStart: 5.5, uWidth: 1 },
  { id: 'Y', label: 'Y', bubble: 'Y', row: 1, uStart: 6.5, uWidth: 1 },
  { id: 'U', label: 'U', bubble: 'U', row: 1, uStart: 7.5, uWidth: 1 },
  { id: 'I', label: 'I', bubble: 'I', row: 1, uStart: 8.5, uWidth: 1 },
  { id: 'O', label: 'O', bubble: 'O', row: 1, uStart: 9.5, uWidth: 1 },
  { id: 'P', label: 'P', bubble: 'P', row: 1, uStart: 10.5, uWidth: 1 },
  { id: 'LBRACKET', label: '[', bubble: '[', row: 1, uStart: 11.5, uWidth: 1 },
  { id: 'RBRACKET', label: ']', bubble: ']', row: 1, uStart: 12.5, uWidth: 1 },
  { id: 'BACKSLASH', label: '\\', bubble: '\\', row: 1, uStart: 13.5, uWidth: 1.5, accent: 'mod' },
  { id: 'HOME', label: 'Home', bubble: 'Home', row: 1, uStart: 15, uWidth: 1, accent: 'mod' },

  { id: 'CAPS', label: 'Caps', bubble: 'Caps', row: 2, uStart: 0, uWidth: 1.75, accent: 'mod' },
  { id: 'A', label: 'A', bubble: 'A', row: 2, uStart: 1.75, uWidth: 1, accent: 'orange' },
  { id: 'S', label: 'S', bubble: 'S', row: 2, uStart: 2.75, uWidth: 1, accent: 'orange' },
  { id: 'D', label: 'D', bubble: 'D', row: 2, uStart: 3.75, uWidth: 1, accent: 'orange' },
  { id: 'F', label: 'F', bubble: 'F', row: 2, uStart: 4.75, uWidth: 1 },
  { id: 'G', label: 'G', bubble: 'G', row: 2, uStart: 5.75, uWidth: 1 },
  { id: 'H', label: 'H', bubble: 'H', row: 2, uStart: 6.75, uWidth: 1 },
  { id: 'J', label: 'J', bubble: 'J', row: 2, uStart: 7.75, uWidth: 1 },
  { id: 'K', label: 'K', bubble: 'K', row: 2, uStart: 8.75, uWidth: 1 },
  { id: 'L', label: 'L', bubble: 'L', row: 2, uStart: 9.75, uWidth: 1 },
  { id: 'SEMICOLON', label: ';', bubble: ';', row: 2, uStart: 10.75, uWidth: 1 },
  { id: 'QUOTE', label: "'", bubble: "'", row: 2, uStart: 11.75, uWidth: 1 },
  { id: 'ENTER', label: 'Enter ↵', bubble: '↵', row: 2, uStart: 12.75, uWidth: 2.25, accent: 'orange' },
  { id: 'PGUP', label: 'PgUp', bubble: 'PgUp', row: 2, uStart: 15, uWidth: 1, accent: 'mod' },

  { id: 'LSHIFT', label: 'Shift', bubble: '⇧', row: 3, uStart: 0, uWidth: 2.25, accent: 'mod' },
  { id: 'Z', label: 'Z', bubble: 'Z', row: 3, uStart: 2.25, uWidth: 1 },
  { id: 'X', label: 'X', bubble: 'X', row: 3, uStart: 3.25, uWidth: 1 },
  { id: 'C', label: 'C', bubble: 'C', row: 3, uStart: 4.25, uWidth: 1 },
  { id: 'V', label: 'V', bubble: 'V', row: 3, uStart: 5.25, uWidth: 1 },
  { id: 'B', label: 'B', bubble: 'B', row: 3, uStart: 6.25, uWidth: 1 },
  { id: 'N', label: 'N', bubble: 'N', row: 3, uStart: 7.25, uWidth: 1 },
  { id: 'M', label: 'M', bubble: 'M', row: 3, uStart: 8.25, uWidth: 1 },
  { id: 'COMMA', label: ',', bubble: ',', row: 3, uStart: 9.25, uWidth: 1 },
  { id: 'DOT', label: '.', bubble: '.', row: 3, uStart: 10.25, uWidth: 1 },
  { id: 'SLASH', label: '/', bubble: '/', row: 3, uStart: 11.25, uWidth: 1 },
  { id: 'RSHIFT', label: 'Shift', bubble: '⇧', row: 3, uStart: 12.25, uWidth: 1.75, accent: 'mod' },
  { id: 'UP', label: '↑', bubble: '↑', row: 3, uStart: 14, uWidth: 1, accent: 'mod' },
  { id: 'PGDN', label: 'PgDn', bubble: 'PgDn', row: 3, uStart: 15, uWidth: 1, accent: 'mod' },

  { id: 'CTRL', label: 'Ctrl', bubble: 'Ctrl', row: 4, uStart: 0, uWidth: 1.25, accent: 'mod' },
  { id: 'WIN', label: 'Win', bubble: 'Win', row: 4, uStart: 1.25, uWidth: 1.25, accent: 'mod' },
  { id: 'ALT', label: 'Alt', bubble: 'Alt', row: 4, uStart: 2.5, uWidth: 1.25, accent: 'mod' },
  { id: 'SPACE', label: '━━━━', bubble: 'Space', row: 4, uStart: 3.75, uWidth: 6.25 },
  { id: 'RALT', label: 'Alt', bubble: 'Alt', row: 4, uStart: 10, uWidth: 1, accent: 'mod' },
  { id: 'FN', label: 'Fn', bubble: 'Fn', row: 4, uStart: 11, uWidth: 1, accent: 'mod' },
  { id: 'RCTRL', label: 'Ctrl', bubble: 'Ctrl', row: 4, uStart: 12, uWidth: 1, accent: 'mod' },
  { id: 'LEFT', label: '←', bubble: '←', row: 4, uStart: 13, uWidth: 1, accent: 'mod' },
  { id: 'DOWN', label: '↓', bubble: '↓', row: 4, uStart: 14, uWidth: 1, accent: 'mod' },
  { id: 'RIGHT', label: '→', bubble: '→', row: 4, uStart: 15, uWidth: 1, accent: 'mod' },
];

export type KeyboardLayoutId = 'ansi65' | 'ansi108';

// Full-Size 108-Key ANSI Mechanical Keyboard (22.5U x 6 rows)
export const ANSI_108_KEYS: readonly AnsiKeyDef[] = [
  { id: 'ESC', label: 'ESC', bubble: 'Esc', row: 0, uStart: 0, uWidth: 1, accent: 'orange' },
  { id: 'F1', label: 'F1', bubble: 'F1', row: 0, uStart: 2, uWidth: 1 },
  { id: 'F2', label: 'F2', bubble: 'F2', row: 0, uStart: 3, uWidth: 1 },
  { id: 'F3', label: 'F3', bubble: 'F3', row: 0, uStart: 4, uWidth: 1 },
  { id: 'F4', label: 'F4', bubble: 'F4', row: 0, uStart: 5, uWidth: 1 },
  { id: 'F5', label: 'F5', bubble: 'F5', row: 0, uStart: 6.5, uWidth: 1, accent: 'mod' },
  { id: 'F6', label: 'F6', bubble: 'F6', row: 0, uStart: 7.5, uWidth: 1, accent: 'mod' },
  { id: 'F7', label: 'F7', bubble: 'F7', row: 0, uStart: 8.5, uWidth: 1, accent: 'mod' },
  { id: 'F8', label: 'F8', bubble: 'F8', row: 0, uStart: 9.5, uWidth: 1, accent: 'mod' },
  { id: 'F9', label: 'F9', bubble: 'F9', row: 0, uStart: 11, uWidth: 1 },
  { id: 'F10', label: 'F10', bubble: 'F10', row: 0, uStart: 12, uWidth: 1 },
  { id: 'F11', label: 'F11', bubble: 'F11', row: 0, uStart: 13, uWidth: 1 },
  { id: 'F12', label: 'F12', bubble: 'F12', row: 0, uStart: 14, uWidth: 1 },
  { id: 'PRTSC', label: 'Prt', bubble: 'PrtSc', row: 0, uStart: 15.25, uWidth: 1, accent: 'mod' },
  { id: 'SCRLK', label: 'Scr', bubble: 'ScrLk', row: 0, uStart: 16.25, uWidth: 1, accent: 'mod' },
  { id: 'PAUSE', label: 'Pau', bubble: 'Pause', row: 0, uStart: 17.25, uWidth: 1, accent: 'mod' },
  { id: 'CALC', label: 'Calc', bubble: 'Calc', row: 0, uStart: 18.5, uWidth: 1, accent: 'mod' },
  { id: 'MUTE', label: 'Mute', bubble: 'Mute', row: 0, uStart: 19.5, uWidth: 1, accent: 'mod' },
  { id: 'VOLDN', label: 'Vol-', bubble: 'Vol-', row: 0, uStart: 20.5, uWidth: 1, accent: 'mod' },
  { id: 'VOLUP', label: 'Vol+', bubble: 'Vol+', row: 0, uStart: 21.5, uWidth: 1, accent: 'mod' },

  { id: 'BACKQUOTE', label: '`~', bubble: '`', row: 1, uStart: 0, uWidth: 1, accent: 'mod' },
  { id: '1', label: '1', bubble: '1', row: 1, uStart: 1, uWidth: 1 },
  { id: '2', label: '2', bubble: '2', row: 1, uStart: 2, uWidth: 1 },
  { id: '3', label: '3', bubble: '3', row: 1, uStart: 3, uWidth: 1 },
  { id: '4', label: '4', bubble: '4', row: 1, uStart: 4, uWidth: 1 },
  { id: '5', label: '5', bubble: '5', row: 1, uStart: 5, uWidth: 1 },
  { id: '6', label: '6', bubble: '6', row: 1, uStart: 6, uWidth: 1 },
  { id: '7', label: '7', bubble: '7', row: 1, uStart: 7, uWidth: 1 },
  { id: '8', label: '8', bubble: '8', row: 1, uStart: 8, uWidth: 1 },
  { id: '9', label: '9', bubble: '9', row: 1, uStart: 9, uWidth: 1 },
  { id: '0', label: '0', bubble: '0', row: 1, uStart: 10, uWidth: 1 },
  { id: 'MINUS', label: '-', bubble: '-', row: 1, uStart: 11, uWidth: 1 },
  { id: 'EQUAL', label: '=', bubble: '=', row: 1, uStart: 12, uWidth: 1 },
  { id: 'BACKSPACE', label: '⌫', bubble: '⌫', row: 1, uStart: 13, uWidth: 2, accent: 'mod' },
  { id: 'INS', label: 'Ins', bubble: 'Ins', row: 1, uStart: 15.25, uWidth: 1, accent: 'mod' },
  { id: 'HOME', label: 'Home', bubble: 'Home', row: 1, uStart: 16.25, uWidth: 1, accent: 'mod' },
  { id: 'PGUP', label: 'PgUp', bubble: 'PgUp', row: 1, uStart: 17.25, uWidth: 1, accent: 'mod' },
  { id: 'NUMLOCK', label: 'Num', bubble: 'Num', row: 1, uStart: 18.5, uWidth: 1, accent: 'mod' },
  { id: 'NUMDIV', label: '/', bubble: 'Num/', row: 1, uStart: 19.5, uWidth: 1, accent: 'mod' },
  { id: 'NUMMUL', label: '*', bubble: 'Num*', row: 1, uStart: 20.5, uWidth: 1, accent: 'mod' },
  { id: 'NUMSUB', label: '-', bubble: 'Num-', row: 1, uStart: 21.5, uWidth: 1, accent: 'mod' },

  { id: 'TAB', label: 'Tab', bubble: 'Tab', row: 2, uStart: 0, uWidth: 1.5, accent: 'mod' },
  { id: 'Q', label: 'Q', bubble: 'Q', row: 2, uStart: 1.5, uWidth: 1 },
  { id: 'W', label: 'W', bubble: 'W', row: 2, uStart: 2.5, uWidth: 1, accent: 'orange' },
  { id: 'E', label: 'E', bubble: 'E', row: 2, uStart: 3.5, uWidth: 1 },
  { id: 'R', label: 'R', bubble: 'R', row: 2, uStart: 4.5, uWidth: 1 },
  { id: 'T', label: 'T', bubble: 'T', row: 2, uStart: 5.5, uWidth: 1 },
  { id: 'Y', label: 'Y', bubble: 'Y', row: 2, uStart: 6.5, uWidth: 1 },
  { id: 'U', label: 'U', bubble: 'U', row: 2, uStart: 7.5, uWidth: 1 },
  { id: 'I', label: 'I', bubble: 'I', row: 2, uStart: 8.5, uWidth: 1 },
  { id: 'O', label: 'O', bubble: 'O', row: 2, uStart: 9.5, uWidth: 1 },
  { id: 'P', label: 'P', bubble: 'P', row: 2, uStart: 10.5, uWidth: 1 },
  { id: 'LBRACKET', label: '[', bubble: '[', row: 2, uStart: 11.5, uWidth: 1 },
  { id: 'RBRACKET', label: ']', bubble: ']', row: 2, uStart: 12.5, uWidth: 1 },
  { id: 'BACKSLASH', label: '\\', bubble: '\\', row: 2, uStart: 13.5, uWidth: 1.5, accent: 'mod' },
  { id: 'DEL', label: 'Del', bubble: 'Del', row: 2, uStart: 15.25, uWidth: 1, accent: 'mod' },
  { id: 'END', label: 'End', bubble: 'End', row: 2, uStart: 16.25, uWidth: 1, accent: 'mod' },
  { id: 'PGDN', label: 'PgDn', bubble: 'PgDn', row: 2, uStart: 17.25, uWidth: 1, accent: 'mod' },
  { id: 'NUM7', label: '7', bubble: 'Num 7', row: 2, uStart: 18.5, uWidth: 1 },
  { id: 'NUM8', label: '8', bubble: 'Num 8', row: 2, uStart: 19.5, uWidth: 1 },
  { id: 'NUM9', label: '9', bubble: 'Num 9', row: 2, uStart: 20.5, uWidth: 1 },
  { id: 'NUMADD', label: '+', bubble: 'Num+', row: 2, uStart: 21.5, uWidth: 1, accent: 'mod' },

  { id: 'CAPS', label: 'Caps', bubble: 'Caps', row: 3, uStart: 0, uWidth: 1.75, accent: 'mod' },
  { id: 'A', label: 'A', bubble: 'A', row: 3, uStart: 1.75, uWidth: 1, accent: 'orange' },
  { id: 'S', label: 'S', bubble: 'S', row: 3, uStart: 2.75, uWidth: 1, accent: 'orange' },
  { id: 'D', label: 'D', bubble: 'D', row: 3, uStart: 3.75, uWidth: 1, accent: 'orange' },
  { id: 'F', label: 'F', bubble: 'F', row: 3, uStart: 4.75, uWidth: 1 },
  { id: 'G', label: 'G', bubble: 'G', row: 3, uStart: 5.75, uWidth: 1 },
  { id: 'H', label: 'H', bubble: 'H', row: 3, uStart: 6.75, uWidth: 1 },
  { id: 'J', label: 'J', bubble: 'J', row: 3, uStart: 7.75, uWidth: 1 },
  { id: 'K', label: 'K', bubble: 'K', row: 3, uStart: 8.75, uWidth: 1 },
  { id: 'L', label: 'L', bubble: 'L', row: 3, uStart: 9.75, uWidth: 1 },
  { id: 'SEMICOLON', label: ';', bubble: ';', row: 3, uStart: 10.75, uWidth: 1 },
  { id: 'QUOTE', label: "'", bubble: "'", row: 3, uStart: 11.75, uWidth: 1 },
  { id: 'ENTER', label: 'Enter ↵', bubble: '↵', row: 3, uStart: 12.75, uWidth: 2.25, accent: 'orange' },
  { id: 'NUM4', label: '4', bubble: 'Num 4', row: 3, uStart: 18.5, uWidth: 1 },
  { id: 'NUM5', label: '5', bubble: 'Num 5', row: 3, uStart: 19.5, uWidth: 1 },
  { id: 'NUM6', label: '6', bubble: 'Num 6', row: 3, uStart: 20.5, uWidth: 1 },

  { id: 'LSHIFT', label: 'Shift', bubble: '⇧', row: 4, uStart: 0, uWidth: 2.25, accent: 'mod' },
  { id: 'Z', label: 'Z', bubble: 'Z', row: 4, uStart: 2.25, uWidth: 1 },
  { id: 'X', label: 'X', bubble: 'X', row: 4, uStart: 3.25, uWidth: 1 },
  { id: 'C', label: 'C', bubble: 'C', row: 4, uStart: 4.25, uWidth: 1 },
  { id: 'V', label: 'V', bubble: 'V', row: 4, uStart: 5.25, uWidth: 1 },
  { id: 'B', label: 'B', bubble: 'B', row: 4, uStart: 6.25, uWidth: 1 },
  { id: 'N', label: 'N', bubble: 'N', row: 4, uStart: 7.25, uWidth: 1 },
  { id: 'M', label: 'M', bubble: 'M', row: 4, uStart: 8.25, uWidth: 1 },
  { id: 'COMMA', label: ',', bubble: ',', row: 4, uStart: 9.25, uWidth: 1 },
  { id: 'DOT', label: '.', bubble: '.', row: 4, uStart: 10.25, uWidth: 1 },
  { id: 'SLASH', label: '/', bubble: '/', row: 4, uStart: 11.25, uWidth: 1 },
  { id: 'RSHIFT', label: 'Shift', bubble: '⇧', row: 4, uStart: 12.25, uWidth: 2.75, accent: 'mod' },
  { id: 'UP', label: '↑', bubble: '↑', row: 4, uStart: 16.25, uWidth: 1, accent: 'mod' },
  { id: 'NUM1', label: '1', bubble: 'Num 1', row: 4, uStart: 18.5, uWidth: 1 },
  { id: 'NUM2', label: '2', bubble: 'Num 2', row: 4, uStart: 19.5, uWidth: 1 },
  { id: 'NUM3', label: '3', bubble: 'Num 3', row: 4, uStart: 20.5, uWidth: 1 },
  { id: 'NUMENTER', label: '↵', bubble: 'Num↵', row: 4, uStart: 21.5, uWidth: 1, accent: 'orange' },

  { id: 'CTRL', label: 'Ctrl', bubble: 'Ctrl', row: 5, uStart: 0, uWidth: 1.25, accent: 'mod' },
  { id: 'WIN', label: 'Win', bubble: 'Win', row: 5, uStart: 1.25, uWidth: 1.25, accent: 'mod' },
  { id: 'ALT', label: 'Alt', bubble: 'Alt', row: 5, uStart: 2.5, uWidth: 1.25, accent: 'mod' },
  { id: 'SPACE', label: '━━━━', bubble: 'Space', row: 5, uStart: 3.75, uWidth: 6.25 },
  { id: 'RALT', label: 'Alt', bubble: 'Alt', row: 5, uStart: 10, uWidth: 1.25, accent: 'mod' },
  { id: 'FN', label: 'Fn', bubble: 'Fn', row: 5, uStart: 11.25, uWidth: 1.25, accent: 'mod' },
  { id: 'MENU', label: 'Menu', bubble: 'Menu', row: 5, uStart: 12.5, uWidth: 1.25, accent: 'mod' },
  { id: 'RCTRL', label: 'Ctrl', bubble: 'Ctrl', row: 5, uStart: 13.75, uWidth: 1.25, accent: 'mod' },
  { id: 'LEFT', label: '←', bubble: '←', row: 5, uStart: 15.25, uWidth: 1, accent: 'mod' },
  { id: 'DOWN', label: '↓', bubble: '↓', row: 5, uStart: 16.25, uWidth: 1, accent: 'mod' },
  { id: 'RIGHT', label: '→', bubble: '→', row: 5, uStart: 17.25, uWidth: 1, accent: 'mod' },
  { id: 'NUM0', label: '0', bubble: 'Num 0', row: 5, uStart: 18.5, uWidth: 2 },
  { id: 'NUMDOT', label: '.', bubble: 'Num.', row: 5, uStart: 20.5, uWidth: 1 },
];

const MODIFIER_IDS = new Set([
  'CTRL', 'RCTRL', 'WIN', 'ALT', 'RALT', 'FN', 'LSHIFT', 'RSHIFT', 'CAPS', 'TAB', 'DEL', 'HOME', 'PGUP', 'PGDN',
]);

export interface SeatedNaiwaUniforms {
  uKeyDir: { value: THREE.Vector3 };
  uFillDir: { value: THREE.Vector3 };
  uRimDir: { value: THREE.Vector3 };
  uShadowTint: { value: THREE.Vector3 };
  uMouthLineCol: { value: THREE.Vector3 };
  uMouthOpen: { value: number };
  uMouthSmile: { value: number };
  uIsCel: { value: number };
  uAwakenGlow: { value: number };
  uHeadYaw: { value: number };
  uHeadPitch: { value: number };
  uBellyJiggle: { value: number };
  uBreathe: { value: number };
  uApplyBodyDeform: { value: number };
}

const SEATED_DEFORM_GLSL = /* glsl */ `
  uniform float uHeadYaw;
  uniform float uHeadPitch;
  uniform float uMouthOpen;
  uniform float uBellyJiggle;
  uniform float uBreathe;
  uniform float uApplyBodyDeform;

  vec3 deformSeatedNaiwa(vec3 p, inout vec3 n) {
    if (uApplyBodyDeform < 0.5) return p;
    vec3 q = p;

    // 0. Real 3D Lower-Jaw Drop when shooting frog tongue (compact head mouth at y = 1.022)!
    if (uMouthOpen > 0.03 && q.y > 0.90 && q.y < 1.020 && q.z > 0.09) {
      float jawW = smoothstep(0.90, 0.99, q.y) * (1.0 - smoothstep(1.010, 1.024, q.y)) * smoothstep(0.09, 0.20, q.z);
      q.y -= jawW * uMouthOpen * 0.048;
      q.z -= jawW * uMouthOpen * 0.010;
    }

    // 1. Seated Pot-Belly breathing & SpringBone jiggle (centered at y = 0.50, z > 0)
    float bellyW = exp(-pow((q.y - 0.50) / 0.32, 2.0)) * smoothstep(-0.04, 0.24, q.z);
    q.z += bellyW * (uBreathe * 0.012 + uBellyJiggle * 0.032);
    q.y += bellyW * uBellyJiggle * 0.020;
    q.x *= 1.0 + bellyW * (uBreathe * 0.010 - uBellyJiggle * 0.012);

    // 2. Smooth Seated Head/Neck rotation (pivot at compact neck waist y = 0.89, z = 0.035)
    float headW = smoothstep(0.81, 1.00, q.y);
    if (headW > 0.001) {
      vec3 pivot = vec3(0.0, 0.89, 0.035);
      vec3 rel = q - pivot;

      float cp = cos(uHeadPitch * headW);
      float sp = sin(uHeadPitch * headW);
      rel = vec3(rel.x, rel.y * cp - rel.z * sp, rel.y * sp + rel.z * cp);
      n = vec3(n.x, n.y * cp - n.z * sp, n.y * sp + n.z * cp);

      float cy = cos(uHeadYaw * headW);
      float sy = sin(uHeadYaw * headW);
      rel = vec3(rel.x * cy + rel.z * sy, rel.y, -rel.x * sy + rel.z * cy);
      n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);

      q = pivot + rel;
    }
    return q;
  }
`;

function createSeatedUniforms(pal: NaiwaV2Palette, style: 'soft-sss' | 'anime-mtoon', applyBodyDeform: boolean): SeatedNaiwaUniforms {
  return {
    uKeyDir: { value: new THREE.Vector3(0.42, 0.72, 0.72).normalize() },
    uFillDir: { value: new THREE.Vector3(-0.66, 0.36, 0.58).normalize() },
    uRimDir: { value: new THREE.Vector3(-0.28, 0.62, -0.74).normalize() },
    uShadowTint: { value: new THREE.Vector3(...pal.shadowTint) },
    uMouthLineCol: { value: new THREE.Vector3(...pal.mouthLine) },
    uMouthOpen: { value: 0.0 },
    uMouthSmile: { value: 0.06 },
    uIsCel: { value: style === 'anime-mtoon' ? 1.0 : 0.0 },
    uAwakenGlow: { value: 0.0 },
    uHeadYaw: { value: 0.0 },
    uHeadPitch: { value: 0.0 },
    uBellyJiggle: { value: 0.0 },
    uBreathe: { value: 0.0 },
    uApplyBodyDeform: { value: applyBodyDeform ? 1.0 : 0.0 },
  };
}

function createSeatedSkinMaterial(uniforms: SeatedNaiwaUniforms, drawMouth: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uDrawMouth: { value: drawMouth ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aAO;
      ${SEATED_DEFORM_GLSL}
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vRestPos;
      varying vec3 vColorSRGB;
      varying float vAO;

      void main() {
        vColorSRGB = color;
        vAO = aAO;
        vRestPos = position;
        vec3 n = normalize(normal);
        vec3 defPos = deformSeatedNaiwa(position, n);
        vec4 worldPos = modelMatrix * vec4(defPos, 1.0);
        vPosW = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uKeyDir;
      uniform vec3 uFillDir;
      uniform vec3 uRimDir;
      uniform vec3 uShadowTint;
      uniform vec3 uMouthLineCol;
      uniform float uMouthOpen;
      uniform float uMouthSmile;
      uniform float uIsCel;
      uniform float uAwakenGlow;
      uniform float uDrawMouth;

      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vRestPos;
      varying vec3 vColorSRGB;
      varying float vAO;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 baseCol = vColorSRGB;

        // Crisp Anti-Aliased Naiwa compact "一字扁蛙嘴" & rounded open frog mouth (y = 1.022, z > 0.18)
        if (uDrawMouth > 0.5 && vRestPos.z > 0.18 && abs(vRestPos.x) < 0.088) {
          float arch = uMouthSmile * 0.52 * (vRestPos.x * vRestPos.x);
          float curveY = 1.022 + arch;
          if (uMouthOpen < 0.05) {
            float dy = abs(vRestPos.y - curveY);
            float xTaper = 1.0 - smoothstep(0.056, 0.078, abs(vRestPos.x));
            float fw = max(fwidth(vRestPos.y), 0.0015);
            float lineAlpha = (1.0 - smoothstep(0.0023, 0.0023 + fw * 1.4, dy)) * xTaper;
            baseCol = mix(baseCol, uMouthLineCol, lineAlpha * 0.94);
          } else {
            // Cute rounded oval open frog mouth (wider center dome, never a boxy rectangular slot!)
            float rx = vRestPos.x / (0.052 + 0.016 * uMouthOpen);
            float cy = curveY - 0.014 * uMouthOpen;
            float ry = (vRestPos.y - cy) / (0.028 * uMouthOpen + 0.005);
            float dEll = sqrt(rx * rx + ry * ry);
            float fw = max(fwidth(dEll), 0.035);
            float inMouth = 1.0 - smoothstep(0.95 - fw, 0.95 + fw, dEll);
            float rimLine = (1.0 - smoothstep(0.86, 1.06, dEll)) * (1.0 - inMouth);
            float innerTongue = smoothstep(0.05, -0.65, ry) * (1.0 - smoothstep(0.45, 0.85, abs(rx)));
            vec3 cavityCol = mix(vec3(0.42, 0.10, 0.16), vec3(0.96, 0.44, 0.54), innerTongue);
            baseCol = mix(baseCol, uMouthLineCol, rimLine * 0.68);
            baseCol = mix(baseCol, cavityCol, inMouth);
          }
        }

        float ndl = dot(N, uKeyDir);
        float fill = dot(N, uFillDir) * 0.5 + 0.5;
        float ao = clamp(vAO, 0.62, 1.0);
        vec3 warmTint = mix(vec3(0.95, 0.84, 0.62), uShadowTint, 0.38);
        vec3 shadeCol = baseCol * warmTint * mix(0.90, 1.0, ao);

        vec3 outCol;
        if (uIsCel > 0.5) {
          float shading = ndl + 0.20;
          float celFactor = smoothstep(-0.05, 0.09, shading) * mix(0.80, 1.0, ao);
          outCol = mix(shadeCol, baseCol * 1.02, celFactor);
          float hiBand = smoothstep(0.74, 0.82, ndl);
          outCol = mix(outCol, min(baseCol * 1.04 + vec3(0.02), vec3(1.0)), hiBand * 0.36);
        } else {
          // IMG_7646 Pure White Cyclorama Soft-Vinyl / Sofubi Lighting (clean, velvety, zero muddy shadows!)
          float wrap = clamp((ndl + 0.76) / 1.76, 0.0, 1.0);
          wrap = smoothstep(0.02, 0.96, wrap);
          outCol = mix(shadeCol, baseCol * 1.025, wrap);

          float sky = N.y * 0.5 + 0.5;
          outCol *= mix(0.955, 1.03, sky * 0.55 + fill * 0.45);
          outCol *= mix(0.88, 1.0, ao);

          vec3 H = normalize(uKeyDir + V);
          float spec = pow(max(dot(N, H), 0.0), 18.0);
          float rimSoft = pow(1.0 - max(dot(N, V), 0.0), 3.0) * (0.38 + 0.62 * sky);
          outCol += vec3(1.0, 0.99, 0.94) * (spec * 0.038 + rimSoft * 0.038);
        }

        // 3D Anime Awakening Fresnel Rim Light (golden-jade aura wrapping Naiwa's silhouette cleanly!)
        if (uAwakenGlow > 0.01) {
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 1.85);
          float outerMask = uDrawMouth > 0.5 ? max(smoothstep(0.12, 0.22, abs(vRestPos.x)), smoothstep(1.15, 1.22, vRestPos.y)) : 1.0;
          float rimBand = smoothstep(0.22, 0.65, fresnel) * outerMask;
          vec3 rimViolet = mix(vec3(0.85, 0.20, 0.98), vec3(0.98, 0.65, 1.00), smoothstep(0.45, 0.85, fresnel));
          // Slight dramatic anime purple ambient tint at outer flanks while keeping throat/mouth midline crisp golden!
          outCol = mix(outCol, outCol * vec3(0.96, 0.90, 1.04), uAwakenGlow * 0.35 * outerMask);
          outCol = mix(outCol, rimViolet, rimBand * uAwakenGlow * 0.84);
        }

        gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
      }
    `,
  });
}

function createSeatedOutlineMaterial(
  uniforms: SeatedNaiwaUniforms,
  colorSRGB: [number, number, number],
  thickness: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    uniforms: {
      ...uniforms,
      uOutlineColor: { value: new THREE.Vector3(...colorSRGB) },
      uThickness: { value: thickness },
    },
    vertexShader: /* glsl */ `
      attribute float aOutlineMask;
      uniform float uThickness;
      uniform float uIsCel;
      ${SEATED_DEFORM_GLSL}
      varying float vAlpha;
      void main() {
        vec3 n = normalize(normal);
        vec3 defPos = deformSeatedNaiwa(position, n);
        float w = uIsCel > 0.5 ? uThickness : 0.0;
        vec3 extruded = defPos + n * (w * aOutlineMask);
        vAlpha = uIsCel > 0.5 ? 0.88 : 0.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uOutlineColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.02) discard;
        gl_FragColor = vec4(uOutlineColor, vAlpha);
      }
    `,
  });
}

// Genuine 3D WebGL GLSL Domain-Warped Cel-Flame Plume Material (renders BEHIND Naiwa via depth buffer!)
function createAnimeAuraPlumeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uTier: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uTier;
      varying vec2 vUv;

      float hash11(float p) {
        p = fract(p * 0.1031);
        p *= p + 33.33;
        p *= p + p;
        return fract(p);
      }
      float noise1D(float x) {
        float i = floor(x);
        float f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash11(i), hash11(i + 1.0), f);
      }

      void main() {
        if (uIntensity < 0.02) discard;

        // x in [-1, 1], y in [0, 1] — Strictly VERTICAL UPWARD-TEARING ANIME FLAME PILLARS (zero horizontal sea-urchin spikes!)
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        if (p.y < 0.02 || p.y > 0.94) discard;

        // Upward S-wave horizontal shear so every flame tongue licks SKYWARD (+Y)!
        float upwardSway = 0.048 * sin(p.y * 8.5 - uTime * 7.2 + p.x * 2.1) * smoothstep(0.10, 0.70, p.y);
        // Taper inward as flames rise (wide base around keyboard/hips -> pointed rising flame spires above shoulders & crown!)
        float taperX = (p.x + upwardSway) / mix(0.92, 0.52, smoothstep(0.08, 0.84, p.y));
        float hEnv = 1.0 - smoothstep(0.58, 0.98, abs(taperX));
        if (hEnv < 0.01) discard;

        // Asymmetric multi-spire vertical flame column heights indexed by X (strictly monotonic in Y -> zero interior holes!)
        float colCoord1 = taperX * 6.4 + 0.35 * sin(p.y * 5.0 - uTime * 5.5);
        float colCoord2 = taperX * 13.5 - 0.28 * cos(p.y * 7.5 - uTime * 8.0) + 3.7;
        float spire1 = pow(1.0 - abs(noise1D(colCoord1 + sin(uTime * 1.7) * 0.4) * 2.0 - 1.0), 1.25);
        float spire2 = pow(1.0 - abs(noise1D(colCoord2 - uTime * 1.3) * 2.0 - 1.0), 1.55);

        // Asymmetric pointed anime flame spires with wide shoulder flare & guaranteed top headroom (< 0.82, zero top clipping!)
        float asymBias = 0.065 * sin(taperX * 3.7 + 0.9) + 0.045 * cos(taperX * 5.3 - 0.5);
        float shoulderFlare = 0.34 + 0.18 * exp(-pow((abs(taperX) - 0.24) / 0.32, 2.0)) + asymBias;
        float maxFlameY = (shoulderFlare + 0.22 * spire1 + 0.11 * spire2) * hEnv * uIntensity;

        float f = maxFlameY - p.y;
        float bottomFade = smoothstep(0.02, 0.12, p.y);
        float fw = max(fwidth(f), 0.010);

        float outerFlame = smoothstep(0.0 - fw, 0.0 + fw, f) * bottomFade;
        float midFlame   = smoothstep(0.055 - fw, 0.055 + fw, f) * bottomFade;
        float darkCore   = smoothstep(0.135 - fw, 0.135 + fw, f) * bottomFade;
        float neonGlow   = smoothstep(-0.065, 0.02, f) * 0.42 * bottomFade * hEnv * uIntensity;

        // ref_sheet_2.png Authentic Dark-Core Cursed Flame Palette:
        // Outer rim: Crisp Black-Indigo Ink (#140526) -> Blazing Neon Magenta-Purple (#D946EF / #A855F7) -> Deep Abyssal Obsidian-Purple Inner Core (#1A0730)!
        vec3 colNeonOuter = vec3(0.88, 0.26, 0.98); // Electric Neon Magenta-Orchid
        vec3 colRoyalMid  = vec3(0.56, 0.12, 0.92); // Intense Cursed Violet
        vec3 colAbyssCore = mix(vec3(0.11, 0.03, 0.21), vec3(0.24, 0.06, 0.42), spire2 * 0.65); // Deep Dark Abyssal Core!

        vec3 col = mix(colNeonOuter, colRoyalMid, midFlame);
        col = mix(col, colAbyssCore, darkCore);

        // Razor-sharp anime black-violet ink line along the outer flame tips
        float inkEdge = outerFlame * (1.0 - smoothstep(0.0, 0.022, f));
        col = mix(col, vec3(0.09, 0.02, 0.18), inkEdge * 0.92);

        vec3 finalRgb = mix(vec3(0.76, 0.22, 0.98), col, outerFlame);
        float alpha = clamp(max(neonGlow, outerFlame * 0.96) * smoothstep(0.0, 0.2, uIntensity), 0.0, 0.97);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
  });
}

// Foreground rising dark-violet & neon-purple vertical soul wisps across lower belly & keyboard rear crease (ref_sheet_2.png depth tie-in!)
function createAnimeFrontWispMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash11(float p) {
        p = fract(p * 0.1031);
        p *= p + 33.33;
        p *= p + p;
        return fract(p);
      }
      float noise1D(float x) {
        float i = floor(x);
        float f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash11(i), hash11(i + 1.0), f);
      }

      void main() {
        if (uIntensity < 0.05) discard;
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float hMask = 1.0 - smoothstep(0.62, 0.98, abs(p.x));

        // Vertical rising flame tongues along rear of keyboard + subtle translucent dark-purple soul wisps licking up lower belly!
        float sway = 0.025 * sin(p.y * 9.0 - uTime * 7.5);
        float s1 = pow(1.0 - abs(noise1D((p.x + sway) * 8.5 + 1.2) * 2.0 - 1.0), 1.35);
        float s2 = pow(1.0 - abs(noise1D((p.x - sway) * 17.0 - uTime * 2.2) * 2.0 - 1.0), 1.80);
        float centerDip = mix(0.62, 1.0, smoothstep(0.08, 0.42, abs(p.x)));
        float maxH = (0.22 + 0.52 * s1 + 0.22 * s2) * centerDip * hMask * uIntensity;

        float f = maxH - p.y;
        float bMask = smoothstep(0.0, 0.10, p.y);
        float fw = max(fwidth(f), 0.016);
        float outer = smoothstep(0.0 - fw, 0.0 + fw, f) * bMask;
        float darkIn = smoothstep(0.14 - fw, 0.14 + fw, f) * bMask;

        // Additional faint rising vertical cursed-energy streaks in the upper half (ties foreground & character together like ref_sheet_2.png!)
        float streakX = pow(1.0 - abs(noise1D(p.x * 22.0 + 5.1) * 2.0 - 1.0), 4.0);
        float streakY = smoothstep(0.15, 0.45, p.y) * (1.0 - smoothstep(0.55, 0.95, p.y)) * (0.5 + 0.5 * sin(p.y * 12.0 - uTime * 9.0));
        float soulStreak = streakX * streakY * (1.0 - smoothstep(0.0, 0.42, abs(p.x))) * 0.48 * uIntensity;

        if (outer < 0.01 && soulStreak < 0.02) discard;

        vec3 flameCol = mix(vec3(0.86, 0.25, 0.98), vec3(0.14, 0.03, 0.26), darkIn);
        float ink = outer * (1.0 - smoothstep(0.0, 0.038, f));
        flameCol = mix(flameCol, vec3(0.08, 0.02, 0.16), ink * 0.88);

        float alpha = clamp(max(outer * 0.88, soulStreak), 0.0, 0.90);
        vec3 outCol = outer > 0.05 ? flameCol : vec3(0.28, 0.06, 0.48);
        gl_FragColor = vec4(outCol, alpha);
      }
    `,
  });
}

function createAnimeFloorRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uTier: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uTier;
      varying vec2 vUv;

      void main() {
        if (uIntensity < 0.05) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 0.98 || r < 0.20) discard;

        float ang = atan(p.y, p.x);
        float w1 = fract(uTime * 0.95);
        float r1 = mix(0.26, 0.95, w1);
        float ring1 = (1.0 - smoothstep(0.0, 0.026, abs(r - r1))) * (1.0 - w1);

        float w2 = fract(uTime * 0.95 + 0.5);
        float r2 = mix(0.26, 0.95, w2);
        float ring2 = (1.0 - smoothstep(0.0, 0.022, abs(r - r2))) * (1.0 - w2);

        float dash = step(0.32, fract((ang / 6.2831853) * 18.0 - uTime * 0.75));
        float innerHalo = (1.0 - smoothstep(0.0, 0.015, abs(r - 0.58))) * dash * 0.85;

        float total = (ring1 + ring2 * 0.85 + innerHalo) * uIntensity;
        vec3 col = mix(vec3(0.54, 0.16, 0.92), vec3(0.88, 0.35, 0.98), smoothstep(0.35, 0.85, r));
        float alpha = clamp(total * 0.78, 0.0, 0.82);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerp3(out: [number, number, number], a: [number, number, number], b: [number, number, number], t: number): void {
  const u = clamp(t, 0, 1);
  out[0] = a[0] + (b[0] - a[0]) * u;
  out[1] = a[1] + (b[1] - a[1]) * u;
  out[2] = a[2] + (b[2] - a[2]) * u;
}

function smin(a: number, b: number, k: number): number {
  if (k <= 0.0001) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function sdEllipsoid(
  px: number, py: number, pz: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number
): number {
  const x = (px - cx) / rx;
  const y = (py - cy) / ry;
  const z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const gx = x / rx, gy = y / ry, gz = z / rz;
  const k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
  return (k0 * (k0 - 1)) / k1;
}

function sdCapsule(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  ra: number, rb: number
): number {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const baba = bax * bax + bay * bay + baz * baz;
  const t = clamp((pax * bax + pay * bay + paz * baz) / (baba + 1e-8), 0, 1);
  const dx = pax - bax * t, dy = pay - bay * t, dz = paz - baz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
}

// High-Likeness V5 IMG_7646 Gourd S-Curve Torso & Frog Head SDF:
// Eliminates the old linear-capsule triangle cone!
// Measured IMG_7646 silhouette ratios:
// - Head dome width ~0.390 (rx = 0.195 at y = 1.275)
// - Concave slender neck waist width ~0.344 (rx = 0.168..0.172 at y = 1.03..1.21 -> neck/head = 0.89!)
// - Gentle pear chest transition (rx = 0.278 at y = 0.82) -> spherical pot-belly ~0.836 (rx = 0.418 at y = 0.495 -> belly/head = 2.14!)
// - Tucked sub-chin throat hollow (y = 1.115, z = 0.236) creating IMG_7646's signature side/3-4 S-curve!
export function evalSeatedNaiwaTorsoSDF(px: number, py: number, pz: number): number {
  // 1. Chunky, compact IMG_7646 head dome (lowered by 0.185m so neck is short, thick, and grounded — zero giraffe/bowling-pin neck!)
  const dCranium = sdEllipsoid(px, py, pz, 0.0, 1.085, 0.045, 0.200, 0.165, 0.210);

  // 2. Subtle protruding flat duck-frog upper lip + tucked chin (mouth at y = 1.022)
  const dUpperLip = sdEllipsoid(px, py, pz, 0.0, 1.032, 0.178, 0.105, 0.033, 0.092);
  const dLowerChin = sdEllipsoid(px, py, pz, 0.0, 0.996, 0.150, 0.092, 0.028, 0.076);

  // 3. Short, chunky concave neck waist (only ~0.09m tall!) swelling immediately into a high, full IMG_7646 pot-belly!
  const dNeckWaist  = sdCapsule(px, py, pz, 0.0, 1.01, 0.032, 0.0, 0.89, 0.042, 0.172, 0.182);
  const dUpperTorso = sdEllipsoid(px, py, pz, 0.0, 0.745, 0.088, 0.312, 0.215, 0.295);
  const dPotBelly   = sdEllipsoid(px, py, pz, 0.0, 0.495, 0.155, 0.432, 0.405, 0.428);
  const dPelvisBase = sdEllipsoid(px, py, pz, 0.0, 0.200, 0.055, 0.412, 0.195, 0.382);

  let d = smin(dCranium, dUpperLip, 0.044);
  d = smin(d, dLowerChin, 0.036);
  d = smin(d, dNeckWaist, 0.058);
  d = smin(d, dUpperTorso, 0.115);
  d = smin(d, dPotBelly, 0.125);
  d = smin(d, dPelvisBase, 0.095);

  // 4. Subtle smooth sub-chin S-curve transition (zero harsh front U-dent!)
  const dThroatHollow = sdEllipsoid(px, py, pz, 0.0, 0.948, 0.268, 0.145, 0.042, 0.048);
  d = smax(d, -dThroatHollow, 0.048);

  // 5. Crisp 3D horizontal mouth cleft groove at y = 1.022
  const dMouthGroove = sdEllipsoid(px, py, pz, 0.0, 1.022, 0.268, 0.082, 0.010, 0.036);
  d = smax(d, -dMouthGroove, 0.007);

  // 6. Soft studio floor contact cushion
  d = smax(d, 0.018 - py, 0.034);
  return d;
}

function evalFrogHandPadSDF(px: number, py: number, pz: number, sideSign: number): number {
  const mx = px * sideSign;
  const dWristPlug = sdEllipsoid(mx, py, pz, 0.0, 0.002, 0.004, 0.054, 0.044, 0.046);
  const dPalm = smin(dWristPlug, sdEllipsoid(mx, py, pz, 0.0, 0.0, 0.048, 0.062, 0.028, 0.050), 0.018);
  // Wide, well-splayed 4 plump rounded olive fingers (matching IMG_7646's cute splayed belly hands, NEVER a 2-prong crab claw!)
  const dThumb = sdCapsule(mx, py, pz, 0.038, 0.008, 0.030, 0.082, 0.022, 0.072, 0.020, 0.0175);
  const dF1    = sdCapsule(mx, py, pz, 0.028, 0.003, 0.066, 0.048, 0.008, 0.128, 0.020, 0.0175);
  const dF2    = sdCapsule(mx, py, pz, 0.000, 0.001, 0.072, 0.002, 0.002, 0.136, 0.0205, 0.0175);
  const dF3    = sdCapsule(mx, py, pz, -0.028, -0.002, 0.064, -0.046, -0.008, 0.122, 0.0195, 0.0165);

  let d = smin(dPalm, dThumb, 0.015);
  d = smin(d, dF1, 0.012);
  d = smin(d, dF2, 0.012);
  d = smin(d, dF3, 0.012);
  return d;
}

function evalFrogFootPadSDF(px: number, py: number, pz: number, sideSign: number): number {
  const mx = px * sideSign;
  const dHeel = sdEllipsoid(mx, py, pz, 0.0, 0.006, 0.012, 0.048, 0.030, 0.050);
  const dWebPad = sdEllipsoid(mx, py, pz, 0.004, -0.002, 0.068, 0.074, 0.024, 0.064);
  const dToeInner = sdCapsule(mx, py, pz, 0.034, -0.002, 0.072, 0.058, -0.006, 0.154, 0.022, 0.019);
  const dToeMid = sdCapsule(mx, py, pz, 0.002, -0.002, 0.080, 0.004, -0.006, 0.168, 0.023, 0.020);
  const dToeOuter = sdCapsule(mx, py, pz, -0.032, -0.002, 0.072, -0.056, -0.006, 0.148, 0.021, 0.018);

  let d = smin(dHeel, dWebPad, 0.024);
  d = smin(d, dToeInner, 0.017);
  d = smin(d, dToeMid, 0.017);
  d = smin(d, dToeOuter, 0.017);
  return d;
}

function evalVolumetricSDFAmbientOcclusion(
  sdfFn: (x: number, y: number, z: number) => number,
  wx: number, wy: number, wz: number,
  nx: number, ny: number, nz: number
): number {
  let occ = 0;
  let weight = 1.0;
  for (let s = 1; s <= 5; s++) {
    const dist = s * 0.024;
    const sd = sdfFn(wx + nx * dist, wy + ny * dist, wz + nz * dist);
    occ += Math.max(0, dist - sd) * weight;
    weight *= 0.68;
  }
  return clamp(1.0 - occ * 2.6, 0.58, 1.0);
}

function extractSDFGeometry(
  res: number,
  bounds: { cx: number; cy: number; cz: number; halfSpan: number },
  sdfFn: (x: number, y: number, z: number) => number,
  colorAndOutlineFn: (x: number, y: number, z: number, outCol: [number, number, number]) => number
): THREE.BufferGeometry {
  const dummyMat = new THREE.MeshBasicMaterial();
  const maxPolyCount = Math.min(180000, Math.max(24000, Math.round(res * res * 24)));
  const mc = new MarchingCubes(res, dummyMat, false, false, maxPolyCount);
  mc.isolation = 0.0;
  const field = mc.field;
  const { cx, cy, cz, halfSpan } = bounds;
  const invRes = 2.0 / res;

  let ptr = 0;
  for (let k = 0; k < res; k++) {
    const wz = cz + (-1.0 + (k + 0.5) * invRes) * halfSpan;
    for (let j = 0; j < res; j++) {
      const wy = cy + (-1.0 + (j + 0.5) * invRes) * halfSpan;
      for (let i = 0; i < res; i++) {
        const wx = cx + (-1.0 + (i + 0.5) * invRes) * halfSpan;
        field[ptr++] = -sdfFn(wx, wy, wz);
      }
    }
  }

  mc.update();
  const rawGeo = mc.geometry;
  const drawCount = (mc as unknown as { count: number }).count;
  const srcPosArr = (rawGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;

  // 先做空间量化顶点焊接（非索引三角汤 -> 索引网格），将顶点数与后续牛顿投影/AO 计算量同时削减 ~5-6 倍
  const vertMap = new Map<number, number>();
  const indices = drawCount > 65535 ? new Uint32Array(drawCount) : new Uint16Array(drawCount);
  const uniqSrc = new Float32Array(drawCount * 3);
  let uniqueCount = 0;

  for (let i = 0; i < drawCount; i++) {
    const sx = srcPosArr[i * 3];
    const sy = srcPosArr[i * 3 + 1];
    const sz = srcPosArr[i * 3 + 2];
    const kx = Math.round(sx * 4096) + 16384;
    const ky = Math.round(sy * 4096) + 16384;
    const kz = Math.round(sz * 4096) + 16384;
    const key = (kx * 32768 + ky) * 32768 + kz;
    let vid = vertMap.get(key);
    if (vid === undefined) {
      vid = uniqueCount++;
      vertMap.set(key, vid);
      uniqSrc[vid * 3] = sx;
      uniqSrc[vid * 3 + 1] = sy;
      uniqSrc[vid * 3 + 2] = sz;
    }
    indices[i] = vid;
  }

  // 立即释放 MarchingCubes 内部大缓冲，避免常驻数十 MB 临时内存
  rawGeo.dispose();
  dummyMat.dispose();

  const positions = new Float32Array(uniqueCount * 3);
  const normals = new Float32Array(uniqueCount * 3);
  const colors = new Float32Array(uniqueCount * 3);
  const outlineMask = new Float32Array(uniqueCount);
  const aoAttr = new Float32Array(uniqueCount);

  const eps = halfSpan * 0.0024;
  const colBuf: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < uniqueCount; i++) {
    let wx = cx + uniqSrc[i * 3] * halfSpan;
    let wy = cy + uniqSrc[i * 3 + 1] * halfSpan;
    let wz = cz + uniqSrc[i * 3 + 2] * halfSpan;

    for (let iter = 0; iter < 2; iter++) {
      const d = sdfFn(wx, wy, wz);
      const gx = sdfFn(wx + eps, wy, wz) - sdfFn(wx - eps, wy, wz);
      const gy = sdfFn(wx, wy + eps, wz) - sdfFn(wx, wy - eps, wz);
      const gz = sdfFn(wx, wy, wz + eps) - sdfFn(wx, wy, wz - eps);
      const gl = Math.hypot(gx, gy, gz) + 1e-9;
      wx -= d * (gx / gl);
      wy -= d * (gy / gl);
      wz -= d * (gz / gl);
    }

    const gx = sdfFn(wx + eps, wy, wz) - sdfFn(wx - eps, wy, wz);
    const gy = sdfFn(wx, wy + eps, wz) - sdfFn(wx, wy - eps, wz);
    const gz = sdfFn(wx, wy, wz + eps) - sdfFn(wx, wy, wz - eps);
    const nl = Math.hypot(gx, gy, gz) + 1e-9;
    const nx = gx / nl, ny = gy / nl, nz = gz / nl;

    positions[i * 3] = wx;
    positions[i * 3 + 1] = wy;
    positions[i * 3 + 2] = wz;

    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;

    const om = colorAndOutlineFn(wx, wy, wz, colBuf);
    colors[i * 3] = colBuf[0];
    colors[i * 3 + 1] = colBuf[1];
    colors[i * 3 + 2] = colBuf[2];
    outlineMask[i] = om;
    aoAttr[i] = evalVolumetricSDFAmbientOcclusion(sdfFn, wx, wy, wz, nx, ny, nz);
  }

  const finalIndices =
    uniqueCount <= 65535 && !(indices instanceof Uint16Array)
      ? new Uint16Array(indices)
      : indices;

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  outGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  outGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  outGeo.setAttribute('aOutlineMask', new THREE.BufferAttribute(outlineMask, 1));
  outGeo.setAttribute('aAO', new THREE.BufferAttribute(aoAttr, 1));
  outGeo.setIndex(new THREE.BufferAttribute(finalIndices, 1));
  return outGeo;
}

// 通过 X 轴严格镜像复用手掌/脚掌 SDF 索引网格，避免对称肢体重复执行 MarchingCubes
function mirrorSDFGeometryX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const srcPos = (src.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
  const srcNrm = (src.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
  const srcCol = (src.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;
  const srcMask = (src.getAttribute('aOutlineMask') as THREE.BufferAttribute).array as Float32Array;
  const srcAo = (src.getAttribute('aAO') as THREE.BufferAttribute).array as Float32Array;

  const pos = new Float32Array(srcPos);
  const nrm = new Float32Array(srcNrm);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = -pos[i];
    nrm[i] = -nrm[i];
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(srcCol), 3));
  out.setAttribute('aOutlineMask', new THREE.BufferAttribute(new Float32Array(srcMask), 1));
  out.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(srcAo), 1));

  const srcIdx = src.getIndex();
  if (srcIdx) {
    const arr = srcIdx.array;
    const flipped = arr instanceof Uint32Array ? new Uint32Array(arr.length) : new Uint16Array(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      flipped[i] = arr[i];
      flipped[i + 1] = arr[i + 2];
      flipped[i + 2] = arr[i + 1];
    }
    out.setIndex(new THREE.BufferAttribute(flipped, 1));
  }
  return out;
}

class BezierFrogArmTube {
  public readonly fillMesh: THREE.Mesh;
  public readonly outlineMesh: THREE.Mesh;
  private readonly segs: number;
  private readonly rad: number;
  private readonly rRoot: number;
  private readonly rTip: number;
  private readonly pts: THREE.Vector3[];
  private readonly cosT: Float32Array;
  private readonly sinT: Float32Array;
  private readonly T = new THREE.Vector3();
  private readonly N = new THREE.Vector3();
  private readonly B = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly lastCtrl = new Float32Array(12);
  private readonly lastEndTangent = new THREE.Vector3(0, 0, 1);
  private hasLastCtrl = false;

  constructor(
    segs: number,
    rad: number,
    skinMat: THREE.Material,
    outlineMat: THREE.Material,
    palette: NaiwaV2Palette,
    rRoot = 0.094,
    rTip = 0.054
  ) {
    this.segs = segs;
    this.rad = rad;
    this.rRoot = rRoot;
    this.rTip = rTip;
    this.cosT = new Float32Array(rad);
    this.sinT = new Float32Array(rad);
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      this.cosT[j] = Math.cos(a);
      this.sinT[j] = Math.sin(a);
    }

    const vCount = (segs + 1) * rad;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));

    const colors = new Float32Array(vCount * 3);
    const outMask = new Float32Array(vCount);
    const aoArr = new Float32Array(vCount);
    aoArr.fill(0.97);
    const col: [number, number, number] = [0, 0, 0];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      // IMG_7646 authentic limb gradient: 78% golden-yellow arm/leg shaft, soft olive airbrush ONLY at distal wrist/ankle tip!
      const g1 = smoothstep(0.75, 0.96, u);
      const g2 = smoothstep(0.90, 1.00, u);
      lerp3(col, palette.bodyYellow, palette.limbOliveMid, g1);
      lerp3(col, col, palette.limbOliveDark, g2 * 0.45);
      const om = smoothstep(0.08, 0.28, u);
      for (let j = 0; j < rad; j++) {
        const idx = i * rad + j;
        colors[idx * 3] = col[0];
        colors[idx * 3 + 1] = col[1];
        colors[idx * 3 + 2] = col[2];
        outMask[idx] = om;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aOutlineMask', new THREE.BufferAttribute(outMask, 1));
    geo.setAttribute('aAO', new THREE.BufferAttribute(aoArr, 1));

    const indices: number[] = [];
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < rad; j++) {
        const a = i * rad + j;
        const b = i * rad + ((j + 1) % rad);
        const c = a + rad;
        const d = b + rad;
        indices.push(a, b, c, b, d, c);
      }
    }
    geo.setIndex(indices);

    this.fillMesh = new THREE.Mesh(geo, skinMat);
    this.outlineMesh = new THREE.Mesh(geo, outlineMat);
    this.fillMesh.frustumCulled = false;
    this.outlineMesh.frustumCulled = false;
    this.pts = Array.from({ length: segs + 1 }, () => new THREE.Vector3());
  }

  public updatePalette(palette: NaiwaV2Palette): void {
    const colAttr = this.fillMesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colAttr.array as Float32Array;
    const col: [number, number, number] = [0, 0, 0];
    for (let i = 0; i <= this.segs; i++) {
      const u = i / this.segs;
      const g1 = smoothstep(0.75, 0.96, u);
      const g2 = smoothstep(0.90, 1.00, u);
      lerp3(col, palette.bodyYellow, palette.limbOliveMid, g1);
      lerp3(col, col, palette.limbOliveDark, g2 * 0.45);
      for (let j = 0; j < this.rad; j++) {
        const idx = i * this.rad + j;
        arr[idx * 3] = col[0];
        arr[idx * 3 + 1] = col[1];
        arr[idx * 3 + 2] = col[2];
      }
    }
    colAttr.needsUpdate = true;
  }

  public updateCurve(
    p0: THREE.Vector3,
    c1: THREE.Vector3,
    c2: THREE.Vector3,
    p3: THREE.Vector3,
    outEndTangent: THREE.Vector3
  ): void {
    const lc = this.lastCtrl;
    if (
      this.hasLastCtrl &&
      Math.abs(p0.x - lc[0]) < 2e-4 && Math.abs(p0.y - lc[1]) < 2e-4 && Math.abs(p0.z - lc[2]) < 2e-4 &&
      Math.abs(c1.x - lc[3]) < 2e-4 && Math.abs(c1.y - lc[4]) < 2e-4 && Math.abs(c1.z - lc[5]) < 2e-4 &&
      Math.abs(c2.x - lc[6]) < 2e-4 && Math.abs(c2.y - lc[7]) < 2e-4 && Math.abs(c2.z - lc[8]) < 2e-4 &&
      Math.abs(p3.x - lc[9]) < 2e-4 && Math.abs(p3.y - lc[10]) < 2e-4 && Math.abs(p3.z - lc[11]) < 2e-4
    ) {
      outEndTangent.copy(this.lastEndTangent);
      return;
    }
    lc[0] = p0.x; lc[1] = p0.y; lc[2] = p0.z;
    lc[3] = c1.x; lc[4] = c1.y; lc[5] = c1.z;
    lc[6] = c2.x; lc[7] = c2.y; lc[8] = c2.z;
    lc[9] = p3.x; lc[10] = p3.y; lc[11] = p3.z;
    this.hasLastCtrl = true;

    const { segs, rad, pts, cosT, sinT, T, N, B, tmp } = this;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const m = 1 - u;
      const m2 = m * m;
      const u2 = u * u;
      pts[i].set(
        m2 * m * p0.x + 3 * m2 * u * c1.x + 3 * m * u2 * c2.x + u2 * u * p3.x,
        m2 * m * p0.y + 3 * m2 * u * c1.y + 3 * m * u2 * c2.y + u2 * u * p3.y,
        m2 * m * p0.z + 3 * m2 * u * c1.z + 3 * m * u2 * c2.z + u2 * u * p3.z
      );
    }

    const pos = (this.fillMesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    const nrm = (this.fillMesh.geometry.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;

    for (let i = 0; i <= segs; i++) {
      T.subVectors(pts[Math.min(segs, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) {
        tmp.set(0, 1, 0);
        if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0);
        N.crossVectors(T, tmp).normalize();
      } else {
        B.crossVectors(N, T);
        if (B.lengthSq() < 1e-6) B.set(0, 0, 1);
        B.normalize();
        N.crossVectors(T, B).normalize();
      }
      B.crossVectors(T, N).normalize();
      if (i === segs) {
        this.lastEndTangent.copy(T);
        outEndTangent.copy(T);
      }

      const u = i / segs;
      const radius = mix(this.rRoot, this.rTip, smoothstep(0.0, 0.95, u)) * (1 + 0.08 * Math.sin(u * Math.PI));

      for (let j = 0; j < rad; j++) {
        const c = cosT[j];
        const s = sinT[j];
        const nx = N.x * c + B.x * s;
        const ny = N.y * c + B.y * s;
        const nz = N.z * c + B.z * s;
        const dst = (i * rad + j) * 3;
        pos[dst] = pts[i].x + nx * radius;
        pos[dst + 1] = pts[i].y + ny * radius;
        pos[dst + 2] = pts[i].z + nz * radius;
        nrm[dst] = nx;
        nrm[dst + 1] = ny;
        nrm[dst + 2] = nz;
      }
    }

    this.fillMesh.geometry.getAttribute('position').needsUpdate = true;
    this.fillMesh.geometry.getAttribute('normal').needsUpdate = true;
  }
}

class Spring3 {
  public readonly pos: THREE.Vector3;
  public readonly vel = new THREE.Vector3();
  public hz: number;
  public damping: number;
  constructor(init: THREE.Vector3, hz = 8.5, damping = 0.80) {
    this.pos = init.clone();
    this.hz = hz;
    this.damping = damping;
  }
  public step(target: THREE.Vector3, dt: number): THREE.Vector3 {
    const w = 2 * Math.PI * this.hz;
    const sub = Math.max(1, Math.ceil(dt * 240));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      this.vel.x += (w * w * (target.x - this.pos.x) - 2 * this.damping * w * this.vel.x) * h;
      this.vel.y += (w * w * (target.y - this.pos.y) - 2 * this.damping * w * this.vel.y) * h;
      this.vel.z += (w * w * (target.z - this.pos.z) - 2 * this.damping * w * this.vel.z) * h;
      this.pos.x += this.vel.x * h;
      this.pos.y += this.vel.y * h;
      this.pos.z += this.vel.z * h;
    }
    return this.pos;
  }
}

function createUnitTaperedKeycapGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const isTop = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    isTop[i] = nrm.getY(i) > 0.7 ? 1.0 : 0.0;
    const y = pos.getY(i);
    if (y > 0) {
      pos.setX(i, pos.getX(i) * 0.80);
      pos.setZ(i, pos.getZ(i) * 0.76 - 0.03);
    }
  }
  geo.computeVertexNormals();
  geo.setAttribute('aIsTop', new THREE.BufferAttribute(isTop, 1));
  return geo;
}

function buildKeycapAtlasTexture(
  keyDefs: readonly AnsiKeyDef[]
): { tex: THREE.Texture; uvRects: Float32Array } {
  const count = keyDefs.length;
  const uvRects = new Float32Array(count * 4);
  if (typeof document === 'undefined') {
    for (let i = 0; i < count; i++) {
      uvRects[i * 4] = 0;
      uvRects[i * 4 + 1] = 0;
      uvRects[i * 4 + 2] = 1;
      uvRects[i * 4 + 3] = 1;
    }
    const dt = new THREE.DataTexture(new Uint8Array([245, 243, 235, 255]), 1, 1);
    dt.needsUpdate = true;
    return { tex: dt, uvRects };
  }

  const atlasW = 1024;
  const cellH = 64;
  const pad = 4;
  const rects: Array<{ x: number; y: number; w: number; h: number }> = new Array(count);
  let curX = pad;
  let curY = pad;
  for (let i = 0; i < count; i++) {
    const cw = Math.max(64, Math.round(64 * keyDefs[i].uWidth));
    if (curX + cw + pad > atlasW) {
      curX = pad;
      curY += cellH + pad;
    }
    rects[i] = { x: curX, y: curY, w: cw, h: cellH };
    curX += cw + pad;
  }
  const rawH = curY + cellH + pad;
  let atlasH = 256;
  while (atlasH < rawH && atlasH < 2048) atlasH *= 2;

  const c = document.createElement('canvas');
  c.width = atlasW;
  c.height = atlasH;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, atlasW, atlasH);

  for (let i = 0; i < count; i++) {
    const def = keyDefs[i];
    const r = rects[i];
    const bgHex =
      def.accent === 'orange' ? '#f59e0b' :
      def.accent === 'mod' ? '#dedbd1' : '#f7f5ec';
    const fgHex = def.accent === 'orange' ? '#241402' : '#1b1e26';

    g.fillStyle = bgHex;
    g.fillRect(r.x, r.y, r.w, r.h);

    g.strokeStyle = 'rgba(255,255,255,0.46)';
    g.lineWidth = 2.5;
    g.strokeRect(r.x + 2.5, r.y + 2.5, r.w - 5, r.h - 5);

    g.fillStyle = fgHex;
    const label = def.label;
    const isLong = label.length >= 4 && label !== '━━━━';
    const fSize = label === '━━━━' ? 15 : isLong ? 16 : label.length >= 2 ? 19 : 28;
    g.font = `900 ${fSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (label === '━━━━') {
      g.fillStyle = 'rgba(28, 18, 4, 0.30)';
      g.beginPath();
      g.roundRect(r.x + r.w * 0.30, r.y + r.h * 0.44, r.w * 0.40, 7, 3.5);
      g.fill();
    } else {
      g.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.52);
    }

    uvRects[i * 4] = (r.x + 0.5) / atlasW;
    uvRects[i * 4 + 1] = 1.0 - (r.y + r.h - 0.5) / atlasH;
    uvRects[i * 4 + 2] = (r.w - 1.0) / atlasW;
    uvRects[i * 4 + 3] = (r.h - 1.0) / atlasH;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return { tex, uvRects };
}

function createInstancedKeycapMaterial(atlasTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTex },
      uKeyDir: { value: new THREE.Vector3(2.1, 4.3, 3.8).normalize() },
      uFillDir: { value: new THREE.Vector3(-2.4, 2.1, 2.6).normalize() },
    },
    vertexShader: /* glsl */ `
      attribute float aIsTop;
      attribute vec4 aUvRect;
      attribute vec3 aSideColor;
      attribute vec4 aEmissive;

      varying vec2 vUv;
      varying float vIsTop;
      varying vec4 vUvRect;
      varying vec3 vSideColor;
      varying vec4 vEmissive;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        vIsTop = aIsTop;
        vUvRect = aUvRect;
        vSideColor = aSideColor;
        vEmissive = aEmissive;

        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        mat3 instLinear = mat3(modelMatrix) * mat3(instanceMatrix);
        vec3 nX = instLinear[0];
        vec3 nY = instLinear[1];
        vec3 nZ = instLinear[2];
        vec3 invSq = vec3(
          1.0 / max(dot(nX, nX), 1e-6),
          1.0 / max(dot(nY, nY), 1e-6),
          1.0 / max(dot(nZ, nZ), 1e-6)
        );
        vWorldNormal = normalize(instLinear * (normal * invSq));
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec3 uKeyDir;
      uniform vec3 uFillDir;

      varying vec2 vUv;
      varying float vIsTop;
      varying vec4 vUvRect;
      varying vec3 vSideColor;
      varying vec4 vEmissive;
      varying vec3 vWorldNormal;

      void main() {
        vec3 baseCol;
        if (vIsTop > 0.5) {
          vec2 atlasUv = vUvRect.xy + vUv * vUvRect.zw;
          baseCol = texture2D(uAtlas, atlasUv).rgb;
        } else {
          baseCol = vSideColor;
        }

        vec3 N = normalize(vWorldNormal);
        float ndKey = max(dot(N, uKeyDir), 0.0);
        float ndFill = max(dot(N, uFillDir), 0.0);
        vec3 lit = baseCol * (0.62 + ndKey * 0.44 + ndFill * 0.16 * vec3(1.0, 0.99, 0.94));
        if (vIsTop > 0.5 && vEmissive.a > 0.001) {
          lit += vEmissive.rgb * vEmissive.a;
        }
        gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function makeShadowDisc(rx: number, rz: number, alpha = 0.16): THREE.Mesh {
  if (typeof document === 'undefined') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: alpha }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    return m;
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 61);
  grad.addColorStop(0, `rgba(42, 34, 20, ${alpha})`);
  grad.addColorStop(0.58, `rgba(42, 34, 20, ${alpha * 0.34})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  return m;
}

export interface KeyRuntimeEntry {
  def: AnsiKeyDef;
  instanceIndex: number;
  lx: number;
  lz: number;
  kw: number;
  kd: number;
  kh: number;
  rot180: boolean;
  baseLocalY: number;
  press: number;
  worldHitPos: THREE.Vector3;
}

interface HeldKeyRecord {
  entry: KeyRuntimeEntry;
  pressedAt: number;
  autoReleaseAt: number | null;
}

export class NaiwaV3Stage {
  public readonly root = new THREE.Group();
  public readonly bodyUniforms: SeatedNaiwaUniforms;
  public readonly armUniforms: SeatedNaiwaUniforms;
  public readonly keys = new Map<string, KeyRuntimeEntry>();

  private palette: NaiwaV2Palette;
  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly bodyOutlineMat: THREE.ShaderMaterial;
  private readonly armOutlineMat: THREE.ShaderMaterial;

  private readonly auraPlumeMat: THREE.ShaderMaterial;
  private readonly auraPlumeMesh: THREE.Mesh;
  private readonly auraFrontMat: THREE.ShaderMaterial;
  private readonly auraFrontMesh: THREE.Mesh;
  private readonly auraFloorMat: THREE.ShaderMaterial;
  private readonly auraFloorMesh: THREE.Mesh;
  private awakenEnergy = 0;
  private awakenTier = 0;

  private readonly rightArmTube: BezierFrogArmTube;
  private readonly leftArmTube: BezierFrogArmTube;
  private readonly rightHandGrp = new THREE.Group();
  private readonly leftHandGrp = new THREE.Group();
  private readonly rightHandGeo: THREE.BufferGeometry;
  private readonly leftHandGeo: THREE.BufferGeometry;

  private readonly rightLegTube: BezierFrogArmTube;
  private readonly leftLegTube: BezierFrogArmTube;
  private readonly rightFootGrp = new THREE.Group();
  private readonly leftFootGrp = new THREE.Group();
  private readonly rightFootGeo: THREE.BufferGeometry;
  private readonly leftFootGeo: THREE.BufferGeometry;

  // 5th Effector: Ballistic 0.24s Frog-Tongue Whip-Strike + Glowing Seal Ring on 5th Keycap!
  private readonly tongueCurvePts = Array.from({ length: 18 }, () => new THREE.Vector3());
  private readonly tongueGeo: THREE.BufferGeometry;
  private readonly tongueMesh: THREE.Mesh;
  private readonly tongueTipMesh: THREE.Mesh;
  private readonly tongueSealRing: THREE.Mesh;
  private readonly tongueTarget = new THREE.Vector3(0, 0.1, 0.78);
  private lastTongueKeyId: string | null = null;
  private tongueStrikeAge = 99;

  private readonly petGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly eyeMeshes: Array<{
    side: -1 | 1;
    sphere: THREE.Mesh;
    eyeMat: THREE.ShaderMaterial;
    happyArc: THREE.Mesh;
  }> = [];

  private readonly kbGroup = new THREE.Group();
  private readonly kbCaseMat: THREE.MeshStandardMaterial;
  private kbKeycapsMesh: THREE.InstancedMesh | null = null;
  private kbKeycapGeo: THREE.BufferGeometry | null = null;
  private kbKeycapMat: THREE.ShaderMaterial | null = null;
  private kbAtlasTex: THREE.Texture | null = null;
  private kbEmissiveAttr: THREE.InstancedBufferAttribute | null = null;
  private readonly kbStaticMeshes: THREE.Mesh[] = [];
  private readonly activePressKeys = new Set<string>();
  private readonly effByIdScratch = new Map<string, LimbEffectorId | 'shockwave'>();
  private readonly keyDummyMat = new THREE.Matrix4();
  private readonly keyDummyPos = new THREE.Vector3();
  private readonly keyDummyQuatId = new THREE.Quaternion();
  private readonly keyDummyQuat180 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  private readonly keyDummyScale = new THREE.Vector3();
  // 每帧零分配复用的向量与矩阵缓存
  private readonly tmpV0 = new THREE.Vector3();
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpV4 = new THREE.Vector3();
  private readonly tmpV5 = new THREE.Vector3();
  private readonly tmpV6 = new THREE.Vector3();
  private readonly tmpV7 = new THREE.Vector3();
  private readonly tmpV8 = new THREE.Vector3();
  private readonly tmpV9 = new THREE.Vector3();
  private readonly tmpV10 = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpPressDir = new THREE.Vector3(0, -0.10, 0.995).normalize();
  private readonly tmpStompDir = new THREE.Vector3(0, -0.06, 0.998).normalize();
  private readonly tmpM4 = new THREE.Matrix4();
  private readonly tmpHandGoalL = new THREE.Vector3();
  private readonly tmpHandGoalR = new THREE.Vector3();
  private readonly tmpProjVec = new THREE.Vector3();
  private readonly tmpTongueP3 = new THREE.Vector3();
  private readonly tmpTongueC1 = new THREE.Vector3();
  private readonly tmpTongueC2 = new THREE.Vector3();
  private readonly tmpTongueT = new THREE.Vector3();
  private readonly tmpTongueN = new THREE.Vector3(1, 0, 0);
  private readonly tmpTongueB = new THREE.Vector3();
  private readonly tmpMouthWorld = new THREE.Vector3();
  private readonly mouseGroup = new THREE.Group();
  private readonly mouseBtnL: THREE.Mesh;
  private readonly mouseBtnR: THREE.Mesh;
  private readonly mouseWheel: THREE.Mesh;
  private readonly mouseHome = new THREE.Vector3(-1.08, 0.016, 0.80);
  private readonly mouseSpring = new Spring3(new THREE.Vector3(-1.08, 0.016, 0.80), 6.8, 0.80);
  private readonly mouseTarget = new THREE.Vector3(-1.08, 0.016, 0.80);
  private mousePressL = 0;
  private mousePressR = 0;
  private mousingUntil = -10;

  private readonly rightHandSpring = new Spring3(new THREE.Vector3(-0.24, 0.50, 0.50), 14.0, 0.78);
  private readonly leftHandSpring = new Spring3(new THREE.Vector3(0.24, 0.50, 0.50), 14.0, 0.78);

  private readonly rightFootRest = new THREE.Vector3(-0.08, 0.052, 0.46);
  private readonly leftFootRest = new THREE.Vector3(0.07, 0.092, 0.42);
  private rightFootU = 0;
  private leftFootU = 0;
  private rightFootHoldUntil = -10;
  private leftFootHoldUntil = -10;
  private readonly rightFootKeyGoal = new THREE.Vector3(-0.24, 0.08, 0.60);
  private readonly leftFootKeyGoal = new THREE.Vector3(0.24, 0.08, 0.60);

  private readonly heldKeys = new Map<string, HeldKeyRecord>();
  private prevChordMap = new Map<string, LimbEffectorId>();
  private lastChordResult: ChordAssignmentResult = {
    bindings: [],
    byEffector: {},
    activeHandCount: 0,
    activeFootCount: 0,
    tongueActive: false,
    shockwaveOverflowCount: 0,
  };

  private readonly sShiftX = new SpringScalar(0, 175, 15);
  private readonly sLeanZ = new SpringScalar(0.02, 130, 14);
  private readonly sSquashY = new SpringScalar(0, 220, 13);
  private readonly sBelly = new SpringScalar(0, 210, 11);
  private readonly sHeadYaw = new SpringScalar(0, 140, 15);
  private readonly sHeadPitch = new SpringScalar(0, 140, 15);
  private readonly sHeadRoll = new SpringScalar(0, 130, 14);
  private readonly gaze = new THREE.Vector2(0, 0);

  private faceMode: NaiwaFaceMode = 'cute';
  // HARD INVARIANT #1: Keyboard faces Naiwa ('cat') by default so Spacebar is CLOSEST TO NAIWA!
  private kbOrientation: 'user' | 'cat' = 'cat';
  private kbLayout: KeyboardLayoutId = 'ansi65';
  private simTime = 0;

  private readonly kbHalfW = (16 * 0.102) * 0.5 + 0.025;
  private readonly kbHalfD = (5 * 0.102) * 0.5 + 0.025;

  constructor(opts?: { paletteId?: keyof typeof NAIWA_V2_PALETTES; style?: 'soft-sss' | 'anime-mtoon' }) {
    const palId = opts?.paletteId ?? 'naiwa-classic';
    this.palette = NAIWA_V2_PALETTES[palId] ?? NAIWA_V2_PALETTES['naiwa-classic'];
    const style = opts?.style ?? 'soft-sss';

    const petShadow = makeShadowDisc(0.64, 0.50, 0.15);
    petShadow.position.set(0, 0.002, 0.16);
    const kbShadow = makeShadowDisc(0.96, 0.36, 0.14);
    kbShadow.position.set(0, 0.002, 0.80);
    const mouseShadow = makeShadowDisc(0.15, 0.19, 0.12);
    mouseShadow.position.copy(this.mouseHome).setY(0.002);
    this.root.add(petShadow, kbShadow, mouseShadow);

    // 3D WebGL GLSL Anime Awakening Shaders (depth-tested BEHIND Naiwa & flat on the studio floor!)
    this.auraPlumeMat = createAnimeAuraPlumeMaterial();
    this.auraPlumeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.50, 1.48), this.auraPlumeMat);
    this.auraPlumeMesh.position.set(0, 0.68, -0.14);
    this.auraPlumeMesh.renderOrder = -2;
    this.auraPlumeMesh.visible = false;

    this.auraFrontMat = createAnimeFrontWispMaterial();
    this.auraFrontMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.58), this.auraFrontMat);
    this.auraFrontMesh.position.set(0, 0.28, 0.58);
    this.auraFrontMesh.renderOrder = 2;
    this.auraFrontMesh.visible = false;

    this.auraFloorMat = createAnimeFloorRingMaterial();
    this.auraFloorMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.40, 2.35), this.auraFloorMat);
    this.auraFloorMesh.rotation.x = -Math.PI / 2;
    this.auraFloorMesh.position.set(0, 0.004, 0.48);
    this.auraFloorMesh.renderOrder = -1;
    this.auraFloorMesh.visible = false;
    this.root.add(this.auraPlumeMesh, this.auraFrontMesh, this.auraFloorMesh);

    this.bodyUniforms = createSeatedUniforms(this.palette, style, true);
    this.armUniforms = createSeatedUniforms(this.palette, style, false);

    this.bodyGeo = extractSDFGeometry(
      68,
      { cx: 0, cy: 0.66, cz: 0.08, halfSpan: 0.72 },
      evalSeatedNaiwaTorsoSDF,
      (wx, wy, wz, outCol) => this.computeBodyVertexColor(wx, wy, wz, outCol)
    );

    const bodySkinMat = createSeatedSkinMaterial(this.bodyUniforms, true);
    this.bodyOutlineMat = createSeatedOutlineMaterial(this.bodyUniforms, this.palette.outlineInk, 0.0075);
    this.petGroup.position.set(0, 0, 0.02);
    this.petGroup.add(new THREE.Mesh(this.bodyGeo, bodySkinMat), new THREE.Mesh(this.bodyGeo, this.bodyOutlineMat));
    this.root.add(this.petGroup);

    // Pivot headGroup at exact shader head rotation pivot (0, 1.04, 0.025)!
    this.headGroup.position.set(0, 0.89, 0.035);
    this.petGroup.add(this.headGroup);

    const arcMat = new THREE.MeshBasicMaterial({ color: '#3b2a14' });

    for (const side of [-1, 1] as const) {
      const eyeHolder = new THREE.Group();
      // Flush-set celadon spheres on the compact pear head dome (matching IMG_7646 without bulky torus eye-bags!)
      eyeHolder.position.set(side * 0.104, 1.106 - 0.89, 0.180 - 0.035);
      eyeHolder.rotation.y = side * 0.34;
      eyeHolder.rotation.x = -0.03;

      const eyeMat = this.createCrispFrogEyeMaterial(this.palette, style === 'anime-mtoon');
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.058, 28, 20), eyeMat);
      sphere.scale.set(1.0, 1.03, 0.88);
      eyeHolder.add(sphere);

      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.046, -0.004, 0.054),
        new THREE.Vector3(0.0, 0.028, 0.060),
        new THREE.Vector3(0.046, -0.004, 0.054)
      );
      const happyArc = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 12, 0.0068, 6, false), arcMat);
      happyArc.visible = false;
      eyeHolder.add(happyArc);

      this.headGroup.add(eyeHolder);
      this.eyeMeshes.push({ side, sphere, eyeMat, happyArc });
    }

    const armSkinMat = createSeatedSkinMaterial(this.armUniforms, false);
    this.armOutlineMat = createSeatedOutlineMaterial(this.armUniforms, this.palette.outlineInk, 0.0068);

    this.rightArmTube = new BezierFrogArmTube(18, 12, armSkinMat, this.armOutlineMat, this.palette, 0.094, 0.054);
    this.leftArmTube = new BezierFrogArmTube(18, 12, armSkinMat, this.armOutlineMat, this.palette, 0.094, 0.054);
    this.rightLegTube = new BezierFrogArmTube(18, 12, armSkinMat, this.armOutlineMat, this.palette, 0.118, 0.060);
    this.leftLegTube = new BezierFrogArmTube(18, 12, armSkinMat, this.armOutlineMat, this.palette, 0.118, 0.060);

    this.root.add(
      this.rightArmTube.fillMesh,
      this.rightArmTube.outlineMesh,
      this.leftArmTube.fillMesh,
      this.leftArmTube.outlineMesh,
      this.rightLegTube.fillMesh,
      this.rightLegTube.outlineMesh,
      this.leftLegTube.fillMesh,
      this.leftLegTube.outlineMesh
    );

    // 右侧手脚执行一次焊接 SDF，左侧通过严格 X 轴镜像复用，消除一半 MarchingCubes 计算
    this.rightHandGeo = extractSDFGeometry(
      36,
      { cx: 0, cy: 0, cz: 0.065, halfSpan: 0.115 },
      (x, y, z) => evalFrogHandPadSDF(x, y, z, -1),
      (_x, _y, z, outCol) => {
        const tip = smoothstep(0.0, 0.115, z);
        lerp3(outCol, this.palette.limbOliveMid, this.palette.limbOliveDark, 0.25 + 0.65 * tip);
        return smoothstep(0.005, 0.035, z);
      }
    );
    this.leftHandGeo = mirrorSDFGeometryX(this.rightHandGeo);
    this.rightHandGrp.add(new THREE.Mesh(this.rightHandGeo, armSkinMat), new THREE.Mesh(this.rightHandGeo, this.armOutlineMat));
    this.leftHandGrp.add(new THREE.Mesh(this.leftHandGeo, armSkinMat), new THREE.Mesh(this.leftHandGeo, this.armOutlineMat));

    this.rightFootGeo = extractSDFGeometry(
      36,
      { cx: 0, cy: 0, cz: 0.075, halfSpan: 0.130 },
      (x, y, z) => evalFrogFootPadSDF(x, y, z, -1),
      (_x, _y, z, outCol) => {
        const tip = smoothstep(0.0, 0.135, z);
        lerp3(outCol, this.palette.limbOliveMid, this.palette.limbOliveDark, 0.25 + 0.65 * tip);
        return smoothstep(0.005, 0.035, z);
      }
    );
    this.leftFootGeo = mirrorSDFGeometryX(this.rightFootGeo);
    this.rightFootGrp.add(new THREE.Mesh(this.rightFootGeo, armSkinMat), new THREE.Mesh(this.rightFootGeo, this.armOutlineMat));
    this.leftFootGrp.add(new THREE.Mesh(this.leftFootGeo, armSkinMat), new THREE.Mesh(this.leftFootGeo, this.armOutlineMat));

    this.root.add(this.rightHandGrp, this.leftHandGrp, this.rightFootGrp, this.leftFootGrp);

    // 5th Effector: Fast Ballistic Coral-Rose Frog Tongue Whip + Luminous 5th-Key Seal Ring!
    const tongueMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      roughness: 0.28,
      metalness: 0.02,
      emissive: '#be123c',
      emissiveIntensity: 0.10,
    });
    const tSegs = 17;
    const tRad = 12;
    this.tongueGeo = new THREE.BufferGeometry();
    this.tongueGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((tSegs + 1) * tRad * 3), 3));
    this.tongueGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((tSegs + 1) * tRad * 3), 3));
    const tIdx: number[] = [];
    for (let i = 0; i < tSegs; i++) {
      for (let j = 0; j < tRad; j++) {
        const a = i * tRad + j;
        const b = i * tRad + ((j + 1) % tRad);
        tIdx.push(a, b, a + tRad, b, b + tRad, a + tRad);
      }
    }
    this.tongueGeo.setIndex(tIdx);
    this.tongueMesh = new THREE.Mesh(this.tongueGeo, tongueMat);
    this.tongueMesh.frustumCulled = false;
    this.tongueMesh.visible = false;
    this.tongueTipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), tongueMat);
    this.tongueTipMesh.scale.set(1.08, 0.88, 1.12);
    this.tongueTipMesh.visible = false;

    const sealGeo = new THREE.RingGeometry(0.032, 0.056, 24);
    sealGeo.rotateX(-Math.PI / 2);
    const sealMat = new THREE.MeshBasicMaterial({
      color: '#fb7185',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.tongueSealRing = new THREE.Mesh(sealGeo, sealMat);
    this.tongueSealRing.visible = false;
    this.root.add(this.tongueMesh, this.tongueTipMesh, this.tongueSealRing);

    // Cozy keyboard proximity ('z = 0.80' so Naiwa sits right behind Spacebar like ref_sheet_1.png!)
    this.kbGroup.position.set(0, 0.038, 0.82);
    this.kbGroup.rotation.x = -0.042;
    this.kbCaseMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.34, metalness: 0.14 });
    this.root.add(this.kbGroup);
    this.rebuildAnsiKeyboard();

    // Cordless Ergonomic Mouse under Naiwa's Right Hand ('-X', viewer-left)
    this.mouseGroup.position.copy(this.mouseHome);
    this.mouseGroup.rotation.y = 0.06;
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#f7f6ef', roughness: 0.26, metalness: 0.04 });
    const seamMat = new THREE.MeshBasicMaterial({ color: '#22252e' });

    const lowerShell = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.124, 0.028, 20), seamMat);
    lowerShell.scale.set(0.84, 1, 1.18);
    lowerShell.position.y = 0.014;
    this.mouseGroup.add(lowerShell);

    const palmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      bodyMat
    );
    palmDome.scale.set(0.84, 0.62, 1.18);
    palmDome.position.y = 0.022;
    this.mouseGroup.add(palmDome);

    const plateGeo = new THREE.BoxGeometry(0.082, 0.014, 0.095);
    this.mouseBtnL = new THREE.Mesh(plateGeo, bodyMat);
    this.mouseBtnL.position.set(0.046, 0.068, 0.048);
    this.mouseBtnL.rotation.x = 0.24;
    this.mouseBtnR = new THREE.Mesh(plateGeo, bodyMat);
    this.mouseBtnR.position.set(-0.046, 0.068, 0.048);
    this.mouseBtnR.rotation.x = 0.24;

    const centerSplit = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.125), seamMat);
    centerSplit.position.set(0, 0.068, 0.046);
    centerSplit.rotation.x = 0.22;

    this.mouseWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.020, 0.014, 14),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3 })
    );
    this.mouseWheel.rotation.z = Math.PI / 2;
    this.mouseWheel.position.set(0, 0.080, 0.050);

    this.mouseGroup.add(this.mouseBtnL, this.mouseBtnR, centerSplit, this.mouseWheel);
    this.root.add(this.mouseGroup);

    this.step(1 / 60);
  }

  private computeBodyVertexColor(wx: number, wy: number, wz: number, outCol: [number, number, number]): number {
    const p = this.palette;
    const crownT = smoothstep(0.92, 1.25, wy);
    const hipT = 1.0 - smoothstep(0.10, 0.48, wy);
    lerp3(outCol, p.bodyYellow, p.crownYellow, crownT);
    lerp3(outCol, outCol, p.hipWarmYellow, hipT * 0.44);

    // High-rising, crisp IMG_7646 soft-vinyl belly patch (reaches y = 0.87 ABOVE armpits, crisp 0.93..0.99 paint edge!)
    if (wz > 0.05) {
      const bx = wx / 0.330;
      const by = (wy - 0.525) / 0.348;
      const bMask = (1.0 - smoothstep(0.93, 0.992, Math.hypot(bx, by))) * smoothstep(0.10, 0.21, wz);
      lerp3(outCol, outCol, p.bellyCream, bMask);
    }

    // Subtle warm-apricot cheek warmth below celadon eyes
    if (wz > 0.14) {
      const chX = (Math.abs(wx) - 0.112) / 0.056;
      const chY = (wy - 1.052) / 0.030;
      const blush = (1.0 - smoothstep(0.20, 1.0, Math.hypot(chX, chY))) * 0.26;
      lerp3(outCol, outCol, p.blushCoral, blush);
    }

    const eyeDist = Math.hypot((Math.abs(wx) - 0.104) / 0.070, (wy - 1.106) / 0.070, (wz - 0.180) / 0.068);
    const snoutDist = Math.hypot(wx / 0.145, (wy - 1.022) / 0.048, (wz - 0.26) / 0.075);
    return smoothstep(0.75, 1.15, eyeDist) * smoothstep(0.65, 1.10, snoutDist);
  }

  private createCrispFrogEyeMaterial(p: NaiwaV2Palette, animeSparkle: boolean): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uIrisOuter: { value: new THREE.Vector3(...p.irisOuter) },
        uIrisInner: { value: new THREE.Vector3(...p.irisInner) },
        uSkinLid: { value: new THREE.Vector3(...p.crownYellow) },
        uOutlineCol: { value: new THREE.Vector3(...p.outlineInk) },
        uGaze: { value: new THREE.Vector2(0, 0) },
        uFierceSlant: { value: 0 },
        uSparkle: { value: animeSparkle ? 0.85 : 0.22 },
        uSide: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uIrisOuter;
        uniform vec3 uIrisInner;
        uniform vec3 uSkinLid;
        uniform vec3 uOutlineCol;
        uniform vec2 uGaze;
        uniform float uFierceSlant;
        uniform float uSparkle;
        uniform float uSide;
        varying vec3 vLocalPos;

        void main() {
          vec3 n = normalize(vLocalPos);
          vec2 uv = n.xy;

          vec2 inwardBias = vec2(-uSide * 0.18, -0.02);
          vec2 gUv = uv - (inwardBias + uGaze * 0.22);
          float r = length(gUv);

          float innerT = 1.0 - smoothstep(0.45, 0.88, r);
          vec3 col = mix(uIrisOuter, uIrisInner, innerT);
          col *= mix(0.88, 1.04, smoothstep(0.65, -0.35, uv.y));

          float pR = mix(0.52, 0.44, uFierceSlant * 0.45);
          float fw = max(fwidth(r), 0.014);
          float pupilMask = 1.0 - smoothstep(pR - fw, pR + fw, r);
          col = mix(col, vec3(0.032, 0.035, 0.042), pupilMask);

          // Crisp softbox catchlight
          vec2 hlSoft = uv - vec2(-0.20, 0.26);
          float softBox = exp(-dot(hlSoft, hlSoft) * 20.0) * 0.24;
          vec2 hl1 = uv - (uGaze * 0.12 + vec2(-0.19, 0.24));
          float c1 = (1.0 - smoothstep(0.075, 0.115, length(hl1))) * uSparkle;
          col += vec3(1.0, 0.995, 0.98) * (softBox + c1 * 0.85);

          // Smooth organic upper-eyelid diagonal slant (ref_sheet_2.png style — zero floating brick brows!)
          if (uFierceSlant > 0.01) {
            float slantLine = mix(0.94, 0.16, uFierceSlant) + (uv.x * uSide) * 0.52 * uFierceSlant;
            float lidFw = max(fwidth(uv.y), 0.016);
            float lidMask = smoothstep(slantLine - lidFw, slantLine + lidFw, uv.y);
            float crease = (1.0 - smoothstep(0.0, 0.036, abs(uv.y - slantLine)));
            vec3 lidCol = mix(uSkinLid * 0.99, uOutlineCol * 0.72, crease * 0.78);
            col = mix(col, lidCol, lidMask);
          }

          // Smooth feather into yellow head dome (zero dark puffy eye-bags!)
          float outerRim = smoothstep(0.86, 0.98, length(uv));
          col = mix(col, uSkinLid * 0.94, outerRim * 0.65);

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
    });
  }

  private disposeKeyboardResources(): void {
    while (this.kbGroup.children.length > 0) {
      this.kbGroup.remove(this.kbGroup.children[0]);
    }
    for (const m of this.kbStaticMeshes) {
      m.geometry.dispose();
      if (m.material !== this.kbCaseMat) {
        if (Array.isArray(m.material)) {
          for (const mat of m.material) mat.dispose();
        } else {
          m.material.dispose();
        }
      }
    }
    this.kbStaticMeshes.length = 0;
    if (this.kbKeycapsMesh) {
      this.kbKeycapsMesh.dispose();
      this.kbKeycapsMesh = null;
    }
    if (this.kbKeycapGeo) {
      this.kbKeycapGeo.dispose();
      this.kbKeycapGeo = null;
    }
    if (this.kbKeycapMat) {
      this.kbKeycapMat.dispose();
      this.kbKeycapMat = null;
    }
    if (this.kbAtlasTex) {
      this.kbAtlasTex.dispose();
      this.kbAtlasTex = null;
    }
    this.kbEmissiveAttr = null;
    this.activePressKeys.clear();
  }

  private writeKeyInstanceTransform(entry: KeyRuntimeEntry): void {
    if (!this.kbKeycapsMesh) return;
    this.keyDummyPos.set(entry.lx, entry.baseLocalY - entry.press * 0.020, entry.lz);
    this.keyDummyScale.set(entry.kw, entry.kh, entry.kd);
    this.keyDummyMat.compose(
      this.keyDummyPos,
      entry.rot180 ? this.keyDummyQuat180 : this.keyDummyQuatId,
      this.keyDummyScale
    );
    this.kbKeycapsMesh.setMatrixAt(entry.instanceIndex, this.keyDummyMat);
  }

  public rebuildAnsiKeyboard(): void {
    this.disposeKeyboardResources();
    this.keys.clear();

    const is108 = this.kbLayout === 'ansi108';
    const keyDefs = is108 ? ANSI_108_KEYS : ANSI_65_KEYS;
    const cols = is108 ? 22.5 : 16.0;
    const rows = is108 ? 6.0 : 5.0;
    const unit = is108 ? 0.068 : 0.090;
    const totalW = cols * unit;
    const totalD = rows * unit;
    (this as unknown as { kbHalfW: number }).kbHalfW = totalW * 0.5 + 0.025;
    (this as unknown as { kbHalfD: number }).kbHalfD = totalD * 0.5 + 0.025;

    this.mouseHome.set(is108 ? -1.04 : -0.94, 0.016, 0.82);
    if (this.simTime > this.mousingUntil) {
      this.mouseTarget.copy(this.mouseHome);
    }

    const rot180 = this.kbOrientation === 'cat';
    this.kbGroup.rotation.x = rot180 ? -0.042 : 0.082;

    const frameW = totalW + 0.088;
    const frameD = totalD + 0.092;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(frameW, 0.056, frameD), this.kbCaseMat);
    chassis.position.y = -0.008;
    this.kbGroup.add(chassis);
    this.kbStaticMeshes.push(chassis);

    const usbPortZ = rot180 ? frameD * 0.5 + 0.002 : -frameD * 0.5 - 0.002;
    const rearAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.022, 0.008),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.32, metalness: 0.55 })
    );
    rearAccent.position.set(rot180 ? totalW * 0.32 : -totalW * 0.32, -0.004, usbPortZ);
    const usbHole = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.011, 0.012),
      new THREE.MeshBasicMaterial({ color: '#090a0f' })
    );
    usbHole.position.copy(rearAccent.position);
    this.kbGroup.add(rearAccent, usbHole);
    this.kbStaticMeshes.push(rearAccent, usbHole);

    const switchPlate = new THREE.Mesh(
      new THREE.BoxGeometry(totalW + 0.018, 0.012, totalD + 0.018),
      new THREE.MeshBasicMaterial({ color: '#111318' })
    );
    switchPlate.position.y = 0.018;
    this.kbGroup.add(switchPlate);
    this.kbStaticMeshes.push(switchPlate);

    const halfCols = cols * 0.5;
    const halfRows = rows * 0.5;

    // 全部 68/108 颗键帽合并为单张共享字根图集 + 单个 InstancedMesh（1 次 DrawCall）
    const { tex: atlasTex, uvRects } = buildKeycapAtlasTexture(keyDefs);
    const unitGeo = createUnitTaperedKeycapGeometry();
    const keyCount = keyDefs.length;
    const sideColors = new Float32Array(keyCount * 3);
    const emissiveArr = new Float32Array(keyCount * 4);
    const colTmp = new THREE.Color();

    unitGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    unitGeo.setAttribute('aSideColor', new THREE.InstancedBufferAttribute(sideColors, 3));
    const emissiveAttr = new THREE.InstancedBufferAttribute(emissiveArr, 4);
    unitGeo.setAttribute('aEmissive', emissiveAttr);

    const keycapMat = createInstancedKeycapMaterial(atlasTex);
    const instMesh = new THREE.InstancedMesh(unitGeo, keycapMat, keyCount);
    instMesh.frustumCulled = false;

    this.kbAtlasTex = atlasTex;
    this.kbKeycapGeo = unitGeo;
    this.kbKeycapMat = keycapMat;
    this.kbKeycapsMesh = instMesh;
    this.kbEmissiveAttr = emissiveAttr;

    for (let idx = 0; idx < keyCount; idx++) {
      const def = keyDefs[idx];
      const isTall2U = is108 && (def.id === 'NUMADD' || def.id === 'NUMENTER');
      const kw = def.uWidth * unit - 0.007;
      const kd = (isTall2U ? 2.0 : 1.0) * unit - 0.007;
      const kh = 0.036;

      const uCenter = def.uStart + def.uWidth * 0.5;
      const rCenter = def.row + (isTall2U ? 1.0 : 0.5);

      const lx = rot180 ? (halfCols - uCenter) * unit : (uCenter - halfCols) * unit;
      const lz = rot180 ? (halfRows - rCenter) * unit : (rCenter - halfRows) * unit;

      const sideHex =
        def.accent === 'orange' ? '#d97706' :
        def.accent === 'mod' ? '#c7c3b7' : '#e5e2d7';
      colTmp.set(sideHex);
      sideColors[idx * 3] = colTmp.r;
      sideColors[idx * 3 + 1] = colTmp.g;
      sideColors[idx * 3 + 2] = colTmp.b;

      const baseLocalY = 0.038;
      const worldHitPos = new THREE.Vector3(lx, baseLocalY + kh * 0.5, lz);
      worldHitPos.applyEuler(this.kbGroup.rotation).add(this.kbGroup.position);

      const entry: KeyRuntimeEntry = {
        def,
        instanceIndex: idx,
        lx,
        lz,
        kw,
        kd,
        kh,
        rot180,
        baseLocalY,
        press: 0,
        worldHitPos,
      };
      this.keys.set(def.id, entry);
      this.writeKeyInstanceTransform(entry);
    }

    instMesh.instanceMatrix.needsUpdate = true;
    this.kbGroup.add(instMesh);

    if (this.heldKeys.size > 0) {
      this.heldKeys.clear();
      this.recomputeChordAllocation();
    }
  }

  public setKeyboardLayout(layout: KeyboardLayoutId): void {
    if (this.kbLayout !== layout) {
      this.kbLayout = layout;
      this.rebuildAnsiKeyboard();
    }
  }

  public getKeyboardLayout(): KeyboardLayoutId {
    return this.kbLayout;
  }

  public setKeyboardOrientation(orientation: 'user' | 'cat'): void {
    if (this.kbOrientation !== orientation) {
      this.kbOrientation = orientation;
      this.rebuildAnsiKeyboard();
    }
  }

  public setKeyboardCaseTheme(theme: KeyboardCaseTheme): void {
    if (theme === 'obsidian-orange') {
      this.kbCaseMat.color.set('#1b1d24');
    } else if (theme === 'matcha-cream') {
      this.kbCaseMat.color.set('#4d7c0f');
    } else {
      this.kbCaseMat.color.set('#1e3a5f');
    }
  }

  public setAwakeningState(energy: number, tier: 0 | 1 | 2 | 3): void {
    this.awakenEnergy = clamp(energy, 0, 1);
    this.awakenTier = tier;
  }

  public setPalette(paletteId: keyof typeof NAIWA_V2_PALETTES): void {
    const next = NAIWA_V2_PALETTES[paletteId];
    if (!next) return;
    this.palette = next;

    const pos = this.bodyGeo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.bodyGeo.getAttribute('color') as THREE.BufferAttribute;
    const arr = colAttr.array as Float32Array;
    const tmpCol: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      this.computeBodyVertexColor(pos.getX(i), pos.getY(i), pos.getZ(i), tmpCol);
      arr[i * 3] = tmpCol[0];
      arr[i * 3 + 1] = tmpCol[1];
      arr[i * 3 + 2] = tmpCol[2];
    }
    colAttr.needsUpdate = true;

    this.rightArmTube.updatePalette(next);
    this.leftArmTube.updatePalette(next);
    this.rightLegTube.updatePalette(next);
    this.leftLegTube.updatePalette(next);

    for (const g of [this.rightHandGeo, this.leftHandGeo, this.rightFootGeo, this.leftFootGeo]) {
      const hp = g.getAttribute('position') as THREE.BufferAttribute;
      const hc = g.getAttribute('color') as THREE.BufferAttribute;
      const ha = hc.array as Float32Array;
      for (let i = 0; i < hp.count; i++) {
        const tip = smoothstep(0.0, 0.13, hp.getZ(i));
        lerp3(tmpCol, next.limbOliveMid, next.limbOliveDark, 0.25 + 0.65 * tip);
        ha[i * 3] = tmpCol[0];
        ha[i * 3 + 1] = tmpCol[1];
        ha[i * 3 + 2] = tmpCol[2];
      }
      hc.needsUpdate = true;
    }

    this.bodyUniforms.uShadowTint.value.set(...next.shadowTint);
    this.bodyUniforms.uMouthLineCol.value.set(...next.mouthLine);
    this.armUniforms.uShadowTint.value.set(...next.shadowTint);
    this.bodyOutlineMat.uniforms.uOutlineColor.value.set(...next.outlineInk);
    this.armOutlineMat.uniforms.uOutlineColor.value.set(...next.outlineInk);

    for (const e of this.eyeMeshes) {
      e.eyeMat.uniforms.uIrisOuter.value.set(...next.irisOuter);
      e.eyeMat.uniforms.uIrisInner.value.set(...next.irisInner);
      e.eyeMat.uniforms.uSkinLid.value.set(...next.crownYellow);
      e.eyeMat.uniforms.uOutlineCol.value.set(...next.outlineInk);
    }
  }

  public setStyle(style: 'soft-sss' | 'anime-mtoon'): void {
    const v = style === 'anime-mtoon' ? 1 : 0;
    this.bodyUniforms.uIsCel.value = v;
    this.armUniforms.uIsCel.value = v;
    for (const e of this.eyeMeshes) {
      e.eyeMat.uniforms.uSparkle.value = v > 0.5 ? 0.85 : 0.22;
    }
  }

  public setFaceMode(mode: NaiwaFaceMode): void {
    this.faceMode = mode;
  }

  public triggerMouseMoveAndClick(nx: number, ny: number, button: 'left' | 'right' | 'none' = 'none'): void {
    this.mousingUntil = this.simTime + 0.95;
    this.mouseTarget.set(
      this.mouseHome.x + clamp(nx, -1, 1) * 0.11,
      this.mouseHome.y,
      this.mouseHome.z + clamp(ny, -1, 1) * 0.09
    );
    if (button === 'left') {
      this.mousePressL = 1;
      this.sSquashY.impulse(-0.65);
    } else if (button === 'right') {
      this.mousePressR = 1;
      this.sSquashY.impulse(-0.65);
    }
    this.gaze.set(-0.55, 0.28);
    this.sHeadYaw.target = -0.16;
    this.sHeadPitch.target = 0.08;
  }

  private resolvePhysicalKey(rawId: string): { id: string; displayLabel?: string } {
    const up = rawId.toUpperCase();
    let canonical = up;
    if (up === ' ' || up === 'SPACEBAR') canonical = 'SPACE';
    else if (up === 'CONTROL' || up === 'CONTROLLEFT') canonical = 'CTRL';
    else if (up === 'CONTROLRIGHT') canonical = 'RCTRL';
    else if (up === 'SHIFT' || up === 'SHIFTLEFT') canonical = 'LSHIFT';
    else if (up === 'SHIFTRIGHT') canonical = 'RSHIFT';
    else if (up === 'ALTLEFT') canonical = 'ALT';
    else if (up === 'ALTRIGHT') canonical = 'RALT';
    else if (up === 'META' || up === 'METALEFT' || up === 'METARIGHT' || up === 'OS') canonical = 'WIN';
    else if (up === 'ESCAPE') canonical = 'ESC';
    else if (up === 'BACKQUOTE' || up === '`') canonical = 'BACKQUOTE';
    else if (up === 'CAPSLOCK') canonical = 'CAPS';
    else if (up === 'BRACKETLEFT' || up === '[') canonical = 'LBRACKET';
    else if (up === 'BRACKETRIGHT' || up === ']') canonical = 'RBRACKET';
    else if (up === 'BACKSLASH' || up === '\\') canonical = 'BACKSLASH';
    else if (up === 'SEMICOLON' || up === ';') canonical = 'SEMICOLON';
    else if (up === 'QUOTE' || up === "'") canonical = 'QUOTE';
    else if (up === 'COMMA' || up === ',') canonical = 'COMMA';
    else if (up === 'PERIOD' || up === '.') canonical = 'DOT';
    else if (up === 'SLASH' || up === '/') canonical = 'SLASH';
    else if (up === 'MINUS' || up === '-') canonical = 'MINUS';
    else if (up === 'EQUAL' || up === '=') canonical = 'EQUAL';
    else if (up === 'DELETE') canonical = 'DEL';
    else if (up === 'INSERT') canonical = 'INS';
    else if (up === 'PAGEUP') canonical = 'PGUP';
    else if (up === 'PAGEDOWN') canonical = 'PGDN';
    else if (up === 'PRINTSCREEN') canonical = 'PRTSC';
    else if (up === 'SCROLLLOCK') canonical = 'SCRLK';
    else if (up === 'CONTEXTMENU') canonical = 'MENU';
    else if (up === 'AUDIOVOLUMEMUTE' || up === 'VOLUMEMUTE') canonical = 'MUTE';
    else if (up === 'AUDIOVOLUMEDOWN' || up === 'VOLUMEDOWN') canonical = 'VOLDN';
    else if (up === 'AUDIOVOLUMEUP' || up === 'VOLUMEUP') canonical = 'VOLUP';
    else if (up === 'LAUNCHCALCULATOR') canonical = 'CALC';
    else if (up === 'NUMPADENTER') canonical = 'NUMENTER';
    else if (up === 'NUMPADDECIMAL') canonical = 'NUMDOT';
    else if (up === 'NUMPADADD') canonical = 'NUMADD';
    else if (up === 'NUMPADSUBTRACT') canonical = 'NUMSUB';
    else if (up === 'NUMPADMULTIPLY') canonical = 'NUMMUL';
    else if (up === 'NUMPADDIVIDE') canonical = 'NUMDIV';
    else if (up.startsWith('NUMPAD') && up.length === 7) canonical = 'NUM' + up.slice(6);
    else if (up === 'ARROWUP') canonical = 'UP';
    else if (up === 'ARROWDOWN') canonical = 'DOWN';
    else if (up === 'ARROWLEFT') canonical = 'LEFT';
    else if (up === 'ARROWRIGHT') canonical = 'RIGHT';
    else if (up.startsWith('KEY') && up.length === 4) canonical = up.slice(3);
    else if (up.startsWith('DIGIT') && up.length === 6) canonical = up.slice(5);

    if (this.keys.has(canonical)) {
      return { id: canonical };
    }

    const compactFallback: Record<string, [string, string]> = {
      BACKQUOTE: ['ESC', '`~'],
      F1: ['1', 'F1'], F2: ['2', 'F2'], F3: ['3', 'F3'], F4: ['4', 'F4'],
      F5: ['5', 'F5'], F6: ['6', 'F6'], F7: ['7', 'F7'], F8: ['8', 'F8'],
      F9: ['9', 'F9'], F10: ['0', 'F10'], F11: ['MINUS', 'F11'], F12: ['EQUAL', 'F12'],
      PRTSC: ['DEL', 'PrtSc'], SCRLK: ['HOME', 'ScrLk'], PAUSE: ['PGUP', 'Pause'],
      INS: ['HOME', 'Ins'], END: ['PGDN', 'End'], MENU: ['FN', 'Menu'],
      CALC: ['FN', 'Calc'], MUTE: ['DEL', 'Mute'], VOLDN: ['MINUS', 'Vol-'], VOLUP: ['EQUAL', 'Vol+'],
      NUMLOCK: ['FN', 'Num'], NUMDIV: ['SLASH', 'Num/'], NUMMUL: ['8', 'Num*'],
      NUMSUB: ['MINUS', 'Num-'], NUMADD: ['EQUAL', 'Num+'], NUMENTER: ['ENTER', 'Num↵'],
      NUMDOT: ['DOT', 'Num.'],
      NUM0: ['0', 'Num 0'], NUM1: ['1', 'Num 1'], NUM2: ['2', 'Num 2'], NUM3: ['3', 'Num 3'],
      NUM4: ['4', 'Num 4'], NUM5: ['5', 'Num 5'], NUM6: ['6', 'Num 6'], NUM7: ['7', 'Num 7'],
      NUM8: ['8', 'Num 8'], NUM9: ['9', 'Num 9'],
    };
    const fb = compactFallback[canonical];
    if (fb && this.keys.has(fb[0])) {
      return { id: fb[0], displayLabel: fb[1] };
    }
    return { id: 'SPACE' };
  }

  private normalizeKeyId(rawId: string): string {
    return this.resolvePhysicalKey(rawId).id;
  }

  public keyDown(
    rawId: string,
    autoReleaseDuration: number | null = null
  ): {
    keyId: string;
    label: string;
    accent: 'orange' | 'mod' | 'normal';
    effector: LimbEffectorId | 'shockwave';
    worldPos: { x: number; y: number; z: number };
  } {
    const resolved = this.resolvePhysicalKey(rawId);
    const id = resolved.id;
    const entry = this.keys.get(id) ?? this.keys.get('SPACE')!;
    entry.press = 1.0;
    this.activePressKeys.add(entry.def.id);

    const existing = this.heldKeys.get(id);
    this.heldKeys.set(id, {
      entry,
      pressedAt: existing ? existing.pressedAt : this.simTime,
      autoReleaseAt: autoReleaseDuration !== null ? this.simTime + autoReleaseDuration : null,
    });

    this.recomputeChordAllocation();

    if (!existing) {
      this.sShiftX.target = clamp(entry.worldHitPos.x * 0.06, -0.05, 0.05);
      this.sSquashY.impulse(-0.85);
      this.sBelly.impulse(1.35);
      this.sHeadYaw.target = clamp(entry.worldHitPos.x * 0.14, -0.16, 0.16);
      this.sHeadPitch.target = 0.09;
      this.sHeadRoll.target = clamp(-entry.worldHitPos.x * 0.06, -0.06, 0.06);
      this.gaze.set(clamp(entry.worldHitPos.x * 0.45, -0.58, 0.58), 0.28);
    }

    const binding = this.lastChordResult.bindings.find((b) => b.keyId === id);
    if (binding?.effector === 'tongue') {
      this.tongueStrikeAge = 0;
      this.lastTongueKeyId = id;
    }

    return {
      keyId: id,
      label: resolved.displayLabel ?? entry.def.bubble,
      accent: entry.def.accent ?? 'normal',
      effector: binding?.effector ?? 'leftHand',
      worldPos: {
        x: entry.worldHitPos.x,
        y: entry.worldHitPos.y,
        z: entry.worldHitPos.z,
      },
    };
  }

  public keyUp(rawId: string): void {
    const id = this.normalizeKeyId(rawId);
    this.heldKeys.delete(id);
    this.recomputeChordAllocation();
  }

  public releaseAllKeys(): void {
    this.heldKeys.clear();
    this.recomputeChordAllocation();
  }

  public setChord(rawIds: readonly string[], holdDuration: number | null = null): HeldKeyVisualInput[] {
    this.heldKeys.clear();
    for (const raw of rawIds) {
      const id = this.normalizeKeyId(raw);
      const entry = this.keys.get(id);
      if (!entry) continue;
      entry.press = 1.0;
      this.activePressKeys.add(entry.def.id);
      this.heldKeys.set(id, {
        entry,
        pressedAt: this.simTime,
        autoReleaseAt: holdDuration !== null ? this.simTime + holdDuration : null,
      });
    }
    this.recomputeChordAllocation();
    if (this.lastChordResult.byEffector.tongue) {
      this.tongueStrikeAge = 0;
      this.lastTongueKeyId = this.lastChordResult.byEffector.tongue.id;
    }
    this.sSquashY.impulse(-0.95);
    this.sBelly.impulse(1.55);
    this.sHeadPitch.target = 0.11;
    return this.getHeldKeyVisuals();
  }

  public pressKey(rawId: string, holdSec = 0.18): {
    keyId: string;
    label: string;
    accent: 'orange' | 'mod' | 'normal';
    effector: LimbEffectorId | 'shockwave';
    worldPos: { x: number; y: number; z: number };
  } {
    return this.keyDown(rawId, holdSec);
  }

  public getChordState(): ChordAssignmentResult {
    return this.lastChordResult;
  }

  public getHeldKeyVisuals(): HeldKeyVisualInput[] {
    return this.lastChordResult.bindings.map((b) => {
      const entry = this.keys.get(b.keyId)!;
      return {
        keyId: b.keyId,
        label: entry.def.bubble,
        worldX: entry.worldHitPos.x,
        worldY: entry.worldHitPos.y,
        worldZ: entry.worldHitPos.z,
        accent: entry.def.accent ?? 'normal',
        effector: b.effector,
      };
    });
  }

  private recomputeChordAllocation(): void {
    const targets: ChordKeyTarget[] = [];
    for (const [id, rec] of this.heldKeys.entries()) {
      targets.push({
        id,
        label: rec.entry.def.bubble,
        x: rec.entry.worldHitPos.x,
        y: rec.entry.worldHitPos.y,
        z: rec.entry.worldHitPos.z,
        pressedAt: rec.pressedAt,
        isModifier: MODIFIER_IDS.has(id),
      });
    }

    const res = solveChordLimbAssignment(targets, {
      mousingActive: this.simTime <= this.mousingUntil,
      prevAssignment: this.prevChordMap,
    });

    const nextPrev = new Map<string, LimbEffectorId>();
    for (const b of res.bindings) {
      if (b.effector !== 'shockwave') {
        nextPrev.set(b.keyId, b.effector);
      }
    }
    this.prevChordMap = nextPrev;
    this.lastChordResult = res;
  }

  public getProjectedAnchors(camera: THREE.Camera, canvasW: number, canvasH: number): {
    kbQuad: [ScreenPt, ScreenPt, ScreenPt, ScreenPt];
    angerAnchor: ScreenPt;
    heroCenter: ScreenPt;
    projectWorld: (wx: number, wy: number, wz: number) => ScreenPt;
  } {
    const tmp = this.tmpProjVec;
    const projectWorld = (wx: number, wy: number, wz: number): ScreenPt => {
      tmp.set(wx, wy, wz).project(camera);
      return {
        x: (tmp.x * 0.5 + 0.5) * canvasW,
        y: (-tmp.y * 0.5 + 0.5) * canvasH,
      };
    };

    const projectKbLocal = (lx: number, ly: number, lz: number): ScreenPt => {
      tmp.set(lx, ly, lz).applyEuler(this.kbGroup.rotation).add(this.kbGroup.position);
      return projectWorld(tmp.x, tmp.y, tmp.z);
    };

    const hw = this.kbHalfW;
    const hd = this.kbHalfD;
    const ky = 0.062;

    return {
      kbQuad: [
        projectKbLocal(-hw, ky, -hd),
        projectKbLocal(hw, ky, -hd),
        projectKbLocal(hw, ky, hd),
        projectKbLocal(-hw, ky, hd),
      ],
      angerAnchor: projectWorld(
        this.petGroup.position.x - 0.168,
        1.21 + this.petGroup.position.y,
        this.petGroup.position.z + 0.15
      ),
      heroCenter: projectWorld(this.petGroup.position.x, 0.72, this.petGroup.position.z + 0.15),
      projectWorld,
    };
  }

  private updateTongueGeometry(mouthOrigin: THREE.Vector3, tipGoal: THREE.Vector3, ext: number): void {
    if (ext < 0.02) {
      this.tongueMesh.visible = false;
      this.tongueTipMesh.visible = false;
      return;
    }
    this.tongueMesh.visible = true;
    this.tongueTipMesh.visible = true;

    const p0 = mouthOrigin;
    const p3 = this.tmpTongueP3.lerpVectors(mouthOrigin, tipGoal, ext);
    const wave = Math.sin(this.simTime * 18) * 0.018 * ext;
    const c1 = this.tmpTongueC1.set(
      p0.x - 0.075 * ext + wave,
      p0.y - 0.04 * ext,
      p0.z + 0.30 * ext
    );
    const c2 = this.tmpTongueC2.set(
      p3.x + 0.095 * ext - wave * 0.5,
      p3.y + 0.22 * ext,
      mix(p0.z, p3.z, 0.72) + 0.12 * ext
    );

    const segs = 17;
    const rad = 12;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const m = 1 - u;
      const m2 = m * m;
      const u2 = u * u;
      this.tongueCurvePts[i].set(
        m2 * m * p0.x + 3 * m2 * u * c1.x + 3 * m * u2 * c2.x + u2 * u * p3.x,
        m2 * m * p0.y + 3 * m2 * u * c1.y + 3 * m * u2 * c2.y + u2 * u * p3.y,
        m2 * m * p0.z + 3 * m2 * u * c1.z + 3 * m * u2 * c2.z + u2 * u * p3.z
      );
    }

    const pos = (this.tongueGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    const nrm = (this.tongueGeo.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
    const T = this.tmpTongueT;
    const N = this.tmpTongueN;
    const B = this.tmpTongueB;

    for (let i = 0; i <= segs; i++) {
      T.subVectors(this.tongueCurvePts[Math.min(segs, i + 1)], this.tongueCurvePts[Math.max(0, i - 1)]).normalize();
      if (i === 0) {
        N.set(1, 0, 0);
        B.crossVectors(T, N).normalize();
        N.crossVectors(B, T).normalize();
      } else {
        B.crossVectors(T, N).normalize();
        N.crossVectors(B, T).normalize();
      }
      const u = i / segs;
      const r = mix(0.021, 0.012, smoothstep(0.0, 0.85, u)) + 0.008 * smoothstep(0.82, 1.0, u);
      for (let j = 0; j < rad; j++) {
        const a = (j / rad) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = N.x * ca + B.x * sa;
        const ny = N.y * ca + B.y * sa * 0.65;
        const nz = N.z * ca + B.z * sa;
        const idx = (i * rad + j) * 3;
        pos[idx] = this.tongueCurvePts[i].x + nx * r;
        pos[idx + 1] = this.tongueCurvePts[i].y + ny * r;
        pos[idx + 2] = this.tongueCurvePts[i].z + nz * r;
        nrm[idx] = nx;
        nrm[idx + 1] = ny;
        nrm[idx + 2] = nz;
      }
    }
    this.tongueGeo.getAttribute('position').needsUpdate = true;
    this.tongueGeo.getAttribute('normal').needsUpdate = true;
    this.tongueTipMesh.position.copy(p3);
  }

  public isSettled(): boolean {
    if (this.heldKeys.size > 0 || this.activePressKeys.size > 0) return false;
    if (this.simTime <= this.mousingUntil || this.mousePressL > 0.01 || this.mousePressR > 0.01) return false;
    if (this.rightFootU > 0.01 || this.leftFootU > 0.01) return false;
    if (this.bodyUniforms.uAwakenGlow.value > 0.02 || this.awakenEnergy > 0.02 || this.awakenTier > 0) return false;
    // 平稳呼吸会让手掌以 v^2 <= 0.0014 随肚皮微幅起伏，阈值设 0.01 既保留按键回弹的 60 FPS，又不阻塞空载降帧
    if (this.rightHandSpring.vel.lengthSq() > 0.01 || this.leftHandSpring.vel.lengthSq() > 0.01) return false;
    if (this.mouseSpring.vel.lengthSq() > 0.005) return false;
    if (Math.abs(this.sSquashY.velocity) > 0.02 || Math.abs(this.sBelly.velocity) > 0.02) return false;
    return true;
  }

  public step(dt: number): void {
    const safeDt = clamp(dt, 0, 0.05);
    this.simTime += safeDt;

    let expiredAny = false;
    for (const [id, rec] of this.heldKeys.entries()) {
      if (rec.autoReleaseAt !== null && this.simTime >= rec.autoReleaseAt) {
        this.heldKeys.delete(id);
        expiredAny = true;
      }
    }
    if (expiredAny) {
      this.recomputeChordAllocation();
    }

    // 仅更新处于按压或回弹状态的键帽实例，静止帧零矩阵计算、零 GPU 上传
    if (this.activePressKeys.size > 0 && this.kbKeycapsMesh && this.kbEmissiveAttr) {
      this.effByIdScratch.clear();
      for (const b of this.lastChordResult.bindings) {
        this.effByIdScratch.set(b.keyId, b.effector);
      }
      const emArr = this.kbEmissiveAttr.array as Float32Array;
      let dirty = false;
      for (const id of this.activePressKeys) {
        const k = this.keys.get(id);
        if (!k) {
          this.activePressKeys.delete(id);
          continue;
        }
        if (this.heldKeys.has(id)) {
          k.press = 1.0;
        } else {
          k.press = Math.max(0, k.press - safeDt * 13);
        }
        this.writeKeyInstanceTransform(k);
        const o = k.instanceIndex * 4;
        if (k.press > 0.08) {
          const eff = this.effByIdScratch.get(id);
          if (eff === 'tongue') {
            emArr[o] = 0.984; emArr[o + 1] = 0.443; emArr[o + 2] = 0.522;
          } else if (eff === 'leftFoot' || eff === 'rightFoot') {
            emArr[o] = 0.518; emArr[o + 1] = 0.800; emArr[o + 2] = 0.086;
          } else {
            emArr[o] = 0.961; emArr[o + 1] = 0.620; emArr[o + 2] = 0.043;
          }
          emArr[o + 3] = k.press * 0.44;
        } else {
          emArr[o] = 0; emArr[o + 1] = 0; emArr[o + 2] = 0; emArr[o + 3] = 0;
          if (!this.heldKeys.has(id) && k.press <= 0) {
            this.activePressKeys.delete(id);
          }
        }
        dirty = true;
      }
      if (dirty) {
        this.kbKeycapsMesh.instanceMatrix.needsUpdate = true;
        this.kbEmissiveAttr.needsUpdate = true;
      }
    }

    const chord = this.lastChordResult;
    const tongueTargetKey = chord.byEffector.tongue;

    if (tongueTargetKey) {
      if (this.lastTongueKeyId !== tongueTargetKey.id) {
        this.lastTongueKeyId = tongueTargetKey.id;
        this.tongueStrikeAge = 0;
      }
      this.tongueStrikeAge += safeDt;
    } else {
      this.lastTongueKeyId = null;
      this.tongueStrikeAge = 99;
    }

    const isTongueWhipping = tongueTargetKey !== undefined && this.tongueStrikeAge < 1.85;
    const tongueWhipExt = !isTongueWhipping
      ? 0
      : this.tongueStrikeAge < 0.08
        ? smoothstep(0, 1, this.tongueStrikeAge / 0.08)
        : this.tongueStrikeAge < 1.68
          ? 1.0
          : 1.0 - smoothstep(0, 1, (this.tongueStrikeAge - 1.68) / 0.17);

    // Update 3D WebGL Awakening Shaders & Fresnel Skin Rim
    const targetAwaken = this.faceMode === 'limitBreak' ? Math.max(this.awakenEnergy, 0.92) : this.awakenEnergy;
    const targetTier = this.faceMode === 'limitBreak' ? Math.max(this.awakenTier, 3) : this.awakenTier;
    const curGlow = this.bodyUniforms.uAwakenGlow.value;
    const nextGlow = curGlow + ( (targetTier >= 3 ? clamp(targetAwaken, 0.85, 1.0) : 0.0) - curGlow ) * Math.min(1, safeDt * 9);
    this.bodyUniforms.uAwakenGlow.value = nextGlow;
    this.armUniforms.uAwakenGlow.value = nextGlow * 0.85;

    if (nextGlow > 0.03) {
      this.auraPlumeMesh.visible = true;
      this.auraPlumeMat.uniforms.uTime.value = this.simTime;
      this.auraPlumeMat.uniforms.uIntensity.value = nextGlow;
      this.auraPlumeMat.uniforms.uTier.value = targetTier;
      this.auraPlumeMesh.position.x = this.petGroup.position.x;
      const scY = targetTier >= 3 ? 1.06 : targetTier >= 2 ? 0.84 : 0.62;
      const scX = targetTier >= 3 ? 1.04 : 0.82;
      this.auraPlumeMesh.scale.set(scX, scY, 1);

      this.auraFrontMesh.visible = targetTier >= 3;
      this.auraFrontMat.uniforms.uTime.value = this.simTime;
      this.auraFrontMat.uniforms.uIntensity.value = nextGlow;
      this.auraFrontMesh.position.x = this.petGroup.position.x * 0.5;

      this.auraFloorMesh.visible = targetTier >= 3;
      this.auraFloorMat.uniforms.uTime.value = this.simTime;
      this.auraFloorMat.uniforms.uIntensity.value = nextGlow;
      this.auraFloorMat.uniforms.uTier.value = targetTier;
    } else {
      this.auraPlumeMesh.visible = false;
      this.auraFrontMesh.visible = false;
      this.auraFloorMesh.visible = false;
    }

    this.sLeanZ.target = chord.bindings.length >= 3 ? 0.14 : chord.bindings.length >= 1 ? 0.09 : 0.01;

    let limbSumX = 0;
    let limbCount = 0;
    for (let i = 0; i < chord.bindings.length; i++) {
      const b = chord.bindings[i];
      if (b.effector !== 'tongue' && b.effector !== 'shockwave') {
        limbSumX += b.target.x;
        limbCount++;
      }
    }
    if (limbCount > 0) {
      this.sShiftX.target = clamp((limbSumX / limbCount) * 0.52, -0.25, 0.25);
    } else {
      this.sShiftX.target *= Math.exp(-5.0 * safeDt);
    }
    this.sHeadYaw.target *= Math.exp(-3.5 * safeDt);
    this.sHeadPitch.target *= Math.exp(-3.5 * safeDt);
    this.sHeadRoll.target *= Math.exp(-4.0 * safeDt);
    this.gaze.multiplyScalar(Math.exp(-3.2 * safeDt));

    if (isTongueWhipping && tongueTargetKey) {
      this.sHeadYaw.target = clamp(tongueTargetKey.x * 0.22, -0.20, 0.20);
      this.sHeadPitch.target = 0.14;
      this.gaze.set(clamp(tongueTargetKey.x * 0.55, -0.65, 0.65), 0.36);
    } else if (this.faceMode === 'bellyLaugh') {
      this.sBelly.impulse(Math.sin(this.simTime * 19) * 0.50);
      this.sHeadPitch.target = -0.12 + Math.sin(this.simTime * 16) * 0.05;
    }

    const shiftX = this.sShiftX.step(safeDt);
    const leanZ = this.sLeanZ.step(safeDt);
    const squash = this.sSquashY.step(safeDt);
    const belly = this.sBelly.step(safeDt);
    const yaw = this.sHeadYaw.step(safeDt);
    const pitch = this.sHeadPitch.step(safeDt);
    const roll = this.sHeadRoll.step(safeDt);
    const breathe = Math.sin(this.simTime * 2.5);

    this.petGroup.position.x = shiftX;
    this.petGroup.position.z = leanZ;
    this.petGroup.scale.set(1 - squash * 0.025, 1 + squash * 0.036, 1 - squash * 0.020);
    this.petGroup.rotation.x = (leanZ - 0.02) * 0.90;
    this.petGroup.rotation.z = roll * 0.38;

    this.bodyUniforms.uBellyJiggle.value = belly;
    this.bodyUniforms.uBreathe.value = breathe;
    this.bodyUniforms.uHeadYaw.value = yaw;
    this.bodyUniforms.uHeadPitch.value = pitch;
    this.bodyUniforms.uMouthOpen.value = isTongueWhipping
      ? tongueWhipExt * 0.78
      : this.faceMode === 'bellyLaugh'
        ? 0.62 + 0.18 * Math.sin(this.simTime * 18)
        : 0.0;
    this.bodyUniforms.uMouthSmile.value =
      this.faceMode === 'bellyLaugh' ? 0.85 :
      this.faceMode === 'happyArc' ? 0.48 :
      this.faceMode === 'limitBreak' ? -0.14 : 0.06;

    this.headGroup.rotation.set(pitch * 0.94, yaw * 0.94, 0, 'YXZ');

    const isArcEyes = (this.faceMode === 'happyArc' || this.faceMode === 'bellyLaugh') && !isTongueWhipping;
    const isFierceEyes = this.faceMode === 'limitBreak';
    const fierceSlant = isFierceEyes ? 0.88 : this.faceMode === 'focused' || chord.activeFootCount > 0 ? 0.28 : 0.0;
    for (let i = 0; i < this.eyeMeshes.length; i++) {
      const e = this.eyeMeshes[i];
      e.sphere.visible = !isArcEyes;
      e.happyArc.visible = isArcEyes;
      e.eyeMat.uniforms.uSide.value = e.side;
      e.eyeMat.uniforms.uGaze.value.copy(this.gaze);
      e.eyeMat.uniforms.uFierceSlant.value = fierceSlant;
    }

    if (this.simTime > this.mousingUntil) {
      this.mouseTarget.lerp(this.mouseHome, 1 - Math.exp(-4 * safeDt));
    }
    const mPos = this.mouseSpring.step(this.mouseTarget, safeDt);
    this.mouseGroup.position.copy(mPos);
    this.mousePressL = Math.max(0, this.mousePressL - safeDt * 11);
    this.mousePressR = Math.max(0, this.mousePressR - safeDt * 11);
    this.mouseBtnL.position.y = 0.068 - this.mousePressL * 0.008;
    this.mouseBtnR.position.y = 0.068 - this.mousePressR * 0.008;

    // --- 1. HANDS ('rightHand' on -X, 'leftHand' on +X) ---
    const evalHandGoal = (
      side: -1 | 1,
      assignedKey: ChordKeyTarget | undefined,
      outGoal: THREE.Vector3
    ): boolean => {
      if (side < 0 && this.simTime <= this.mousingUntil) {
        outGoal.set(mPos.x + 0.015, mPos.y + 0.072, mPos.z - 0.055);
        return true;
      }
      if (assignedKey && this.faceMode !== 'bellyLaugh') {
        outGoal.set(assignedKey.x, assignedKey.y + 0.018, assignedKey.z - 0.132);
        return true;
      }
      const laughBounce = this.faceMode === 'bellyLaugh' ? Math.sin(this.simTime * 18) * 0.032 : 0;
      outGoal.set(
        this.petGroup.position.x + side * 0.245,
        0.515 + breathe * 0.008 + laughBounce,
        this.petGroup.position.z + 0.525 + breathe * 0.012 + belly * 0.026
      );
      return false;
    };

    const rOnDesk = evalHandGoal(-1, chord.byEffector.rightHand, this.tmpHandGoalR);
    const lOnDesk = evalHandGoal(1, chord.byEffector.leftHand, this.tmpHandGoalL);
    const rWrist = this.rightHandSpring.step(this.tmpHandGoalR, safeDt);
    const lWrist = this.leftHandSpring.step(this.tmpHandGoalL, safeDt);

    const updateSingleArm = (
      side: -1 | 1,
      tube: BezierFrogArmTube,
      handGrp: THREE.Group,
      wrist: THREE.Vector3,
      onDesk: boolean
    ) => {
      const px = this.petGroup.position.x;
      const pz = this.petGroup.position.z;
      const shoulder = this.tmpV0.set(px + side * 0.235, 0.715 + squash * 0.016, pz + 0.105);
      const dist = shoulder.distanceTo(wrist);
      const elbowBow = onDesk ? clamp(0.24 + (0.92 - dist) * 0.22, 0.19, 0.34) : 0.20;
      const arcLift = onDesk ? clamp(0.14 + (0.95 - dist) * 0.18, 0.11, 0.24) : 0.01;

      const c1 = this.tmpV1.lerpVectors(shoulder, wrist, 0.36);
      c1.x += side * elbowBow;
      c1.y += onDesk ? arcLift * 0.55 : -0.03;
      c1.z += onDesk ? 0.10 : 0.12;

      const c2 = this.tmpV2.lerpVectors(shoulder, wrist, 0.72);
      c2.x += side * (elbowBow * 0.52);
      c2.y += onDesk ? arcLift * 0.95 : -0.02;
      c2.z += onDesk ? 0.08 : 0.11;

      const minClearR = 0.505;
      for (let ci = 0; ci < 2; ci++) {
        const ctrl = ci === 0 ? c1 : c2;
        const dx = ctrl.x - px;
        const dz = ctrl.z - (pz + 0.14);
        const rHoriz = Math.hypot(dx, dz);
        if (ctrl.y < 0.76 && rHoriz < minClearR && rHoriz > 1e-4) {
          const push = minClearR / rHoriz;
          ctrl.x = px + dx * push;
          ctrl.z = (pz + 0.14) + dz * push;
        }
      }

      const endTangent = this.tmpV3;
      tube.updateCurve(shoulder, c1, c2, wrist, endTangent);

      if (onDesk) {
        handGrp.position.copy(wrist);
        const lookTarget = this.tmpV4.copy(wrist).add(this.tmpPressDir);
        this.tmpM4.lookAt(lookTarget, wrist, this.tmpUp);
        handGrp.quaternion.setFromRotationMatrix(this.tmpM4);
      } else {
        handGrp.position.copy(wrist).addScaledVector(endTangent, -0.028);
        const bellyCenter = this.tmpV4.set(px, 0.495, pz + 0.155);
        const surfNormal = this.tmpV5.copy(wrist).sub(bellyCenter).normalize();
        const acrossBelly = this.tmpV6.set(-side * 0.92, -0.04, 0.38);
        acrossBelly.addScaledVector(surfNormal, -acrossBelly.dot(surfNormal)).normalize();
        const lookTarget = this.tmpV7.copy(handGrp.position).add(acrossBelly);
        this.tmpM4.lookAt(lookTarget, handGrp.position, surfNormal);
        handGrp.quaternion.setFromRotationMatrix(this.tmpM4);
      }
    };

    updateSingleArm(-1, this.rightArmTube, this.rightHandGrp, rWrist, rOnDesk);
    updateSingleArm(1, this.leftArmTube, this.leftHandGrp, lWrist, lOnDesk);

    // --- 2. CROSS-LEGGED LEGS ('盘腿坐' -> Plump Frog Feet!) ---
    const rfTargetKey = chord.byEffector.rightFoot;
    const lfTargetKey = chord.byEffector.leftFoot;

    if (rfTargetKey) {
      this.rightFootKeyGoal.set(rfTargetKey.x, rfTargetKey.y + 0.014, rfTargetKey.z - 0.160);
      this.rightFootHoldUntil = this.simTime + 0.24;
      this.rightFootU = Math.min(1, this.rightFootU + safeDt * 10.5);
    } else if (this.simTime > this.rightFootHoldUntil) {
      this.rightFootU = Math.max(0, this.rightFootU - safeDt * 6.5);
    }

    if (lfTargetKey) {
      this.leftFootKeyGoal.set(lfTargetKey.x, lfTargetKey.y + 0.014, lfTargetKey.z - 0.160);
      this.leftFootHoldUntil = this.simTime + 0.24;
      this.leftFootU = Math.min(1, this.leftFootU + safeDt * 10.5);
    } else if (this.simTime > this.leftFootHoldUntil) {
      this.leftFootU = Math.max(0, this.leftFootU - safeDt * 6.5);
    }

    const updateSingleLeg = (
      side: -1 | 1,
      tube: BezierFrogArmTube,
      footGrp: THREE.Group,
      restAnkle: THREE.Vector3,
      keyGoal: THREE.Vector3,
      uRaw: number
    ) => {
      const u = smoothstep(0, 1, uRaw);
      const px = this.petGroup.position.x;
      const pz = this.petGroup.position.z;
      const hip = this.tmpV0.set(px + side * 0.225, 0.205, pz + 0.085);

      const restV0 = {
        x: px + restAnkle.x,
        y: restAnkle.y,
        z: pz + restAnkle.z,
      };
      const bez = evalCrossLeggedFootBezier(restV0, keyGoal, side, u);
      const ankle = this.tmpV1.set(bez.x, bez.y, bez.z);

      const kneeRestC1 = this.tmpV2.set(px + side * 0.48, 0.138, pz + 0.24);
      const kneeRestC2 = this.tmpV3.set(px + side * 0.22, restAnkle.y + 0.025, restV0.z - 0.03);
      const kneeActC1 = this.tmpV4.set(mix(hip.x, ankle.x, 0.35) + side * 0.16, 0.29, mix(hip.z, ankle.z, 0.35) + 0.03);
      const kneeActC2 = this.tmpV5.set(mix(hip.x, ankle.x, 0.72) + side * 0.06, ankle.y + 0.11, ankle.z - 0.06);

      const c1 = this.tmpV6.lerpVectors(kneeRestC1, kneeActC1, u);
      const c2 = this.tmpV7.lerpVectors(kneeRestC2, kneeActC2, u);

      const endTangent = this.tmpV8;
      tube.updateCurve(hip, c1, c2, ankle, endTangent);

      footGrp.position.copy(ankle);
      const restDir = this.tmpV9.set(-side * 0.88, -0.05, 0.46).normalize();
      const footDir = this.tmpV10.lerpVectors(restDir, this.tmpStompDir, u).normalize();
      const lookAtPt = this.tmpV4.copy(ankle).add(footDir);
      this.tmpM4.lookAt(lookAtPt, ankle, this.tmpUp);
      footGrp.quaternion.setFromRotationMatrix(this.tmpM4);
    };

    updateSingleLeg(-1, this.rightLegTube, this.rightFootGrp, this.rightFootRest, this.rightFootKeyGoal, this.rightFootU);
    updateSingleLeg(1, this.leftLegTube, this.leftFootGrp, this.leftFootRest, this.leftFootKeyGoal, this.leftFootU);

    // --- 3. BALLISTIC 0.24s FROG-TONGUE WHIP + GLOWING 5TH-KEY SEAL RING ---
    if (tongueTargetKey) {
      this.tongueTarget.set(tongueTargetKey.x, tongueTargetKey.y + 0.018, tongueTargetKey.z);
      this.tongueSealRing.visible = this.tongueStrikeAge >= 0.07;
      this.tongueSealRing.position.set(tongueTargetKey.x, tongueTargetKey.y + 0.004, tongueTargetKey.z);
      const ringPulse = 1.0 + 0.14 * Math.sin(this.simTime * 16);
      this.tongueSealRing.scale.setScalar(ringPulse);
    } else {
      this.tongueSealRing.visible = false;
    }

    if (tongueWhipExt >= 0.02) {
      this.petGroup.updateMatrixWorld(true);
      this.tmpMouthWorld.set(0, 1.008 - 0.89, 0.232 - 0.035).applyMatrix4(this.headGroup.matrixWorld);
      this.updateTongueGeometry(this.tmpMouthWorld, this.tongueTarget, tongueWhipExt);
    } else if (this.tongueMesh.visible || this.tongueTipMesh.visible) {
      this.tongueMesh.visible = false;
      this.tongueTipMesh.visible = false;
    }
  }

  public dispose(): void {
    this.disposeKeyboardResources();
    this.bodyGeo.dispose();
    this.rightHandGeo.dispose();
    this.leftHandGeo.dispose();
    this.rightFootGeo.dispose();
    this.leftFootGeo.dispose();
    this.tongueGeo.dispose();
    this.rightArmTube.fillMesh.geometry.dispose();
    this.leftArmTube.fillMesh.geometry.dispose();
    this.rightLegTube.fillMesh.geometry.dispose();
    this.leftLegTube.fillMesh.geometry.dispose();
    this.bodyOutlineMat.dispose();
    this.armOutlineMat.dispose();
    this.auraPlumeMat.dispose();
    this.auraFrontMat.dispose();
    this.auraFloorMat.dispose();
    this.kbCaseMat.dispose();
  }
}

export { NaiwaV3Stage as NaiwaV4Stage };
