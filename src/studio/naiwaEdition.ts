import type { CatSkinConfig } from '../catSkins.ts';
import type { AccessoryDef, EquippedAccessoriesMap } from './accessories.ts';
import type { CustomActionDef } from './actionTimeline.ts';
import type { KeyboardProfileId, KeyboardVfxId } from './keyboardStudio.ts';
import type { KeyboardLayoutId } from '../keyboardLayout.ts';

export interface KeyboardColorTheme {
  id: string;
  name: string;
  chassisColor: string;
  bezelColor: string;
  plateColor: string;
  keySideBase: string;
  keySideMod: string;
  keySideAccent: string;
  keyTopTint: string;
  accentPrimary: string;
  accentSecondary: string;
}

function encodeInlineSvgBase64(svg: string): string {
  const bytes = new TextEncoder().encode(svg.trim());
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : (globalThis as unknown as { Buffer: { from(s: string, e: string): { toString(e: string): string } } }).Buffer.from(
          svg.trim(),
          'utf8',
        ).toString('base64');
  return `data:image/svg+xml;base64,${b64}`;
}

function buildNaiwaMuseumSvgFrame(variant: 'idle' | 'left' | 'right' | 'both' | 'blink' | 'happy' | 'sleep'): string {
  const leftArmY = variant === 'left' || variant === 'both' ? 196 : 168;
  const rightArmY = variant === 'right' || variant === 'both' ? 196 : 168;
  const eyesMarkup =
    variant === 'blink' || variant === 'sleep'
      ? `<line x1="66" y1="62" x2="98" y2="62" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
         <line x1="142" y1="62" x2="174" y2="62" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>`
      : variant === 'happy'
        ? `<path d="M66 66 Q82 48 98 66" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
           <path d="M142 66 Q158 48 174 66" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>`
        : `<circle cx="82" cy="60" r="19" fill="#6ee733" stroke="#365314" stroke-width="3.5"/>
           <circle cx="158" cy="60" r="19" fill="#6ee733" stroke="#365314" stroke-width="3.5"/>
           <circle cx="84" cy="60" r="8" fill="#111827"/>
           <circle cx="156" cy="60" r="8" fill="#111827"/>
           <circle cx="88" cy="54" r="3.5" fill="#ffffff"/>
           <circle cx="160" cy="54" r="3.5" fill="#ffffff"/>`;

  const mouthMarkup =
    variant === 'happy'
      ? `<path d="M74 102 Q120 144 166 102 Z" fill="#e11d48" stroke="#4c0519" stroke-width="3.5"/>
         <ellipse cx="120" cy="118" rx="22" ry="9" fill="#fb7185"/>`
      : variant === 'sleep'
        ? `<ellipse cx="120" cy="105" rx="9" ry="6" fill="#be123c"/>`
        : `<path d="M72 102 Q120 124 168 102" fill="none" stroke="#422006" stroke-width="4.5" stroke-linecap="round"/>`;

  return encodeInlineSvgBase64(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
      <ellipse cx="120" cy="152" rx="78" ry="70" fill="#f7d44c" stroke="#713f12" stroke-width="4"/>
      <ellipse cx="120" cy="164" rx="56" ry="48" fill="#fffbeb"/>
      <ellipse cx="120" cy="96" rx="74" ry="46" fill="#f7d44c" stroke="#713f12" stroke-width="4"/>
      <circle cx="82" cy="58" r="26" fill="#f7d44c" stroke="#713f12" stroke-width="4"/>
      <circle cx="158" cy="58" r="26" fill="#f7d44c" stroke="#713f12" stroke-width="4"/>
      <ellipse cx="58" cy="102" rx="16" ry="11" fill="#fca5a5" opacity="0.65"/>
      <ellipse cx="182" cy="102" rx="16" ry="11" fill="#fca5a5" opacity="0.65"/>
      ${eyesMarkup}
      ${mouthMarkup}
      <ellipse cx="54" cy="${leftArmY}" rx="18" ry="13" fill="#eab308" stroke="#713f12" stroke-width="3.5"/>
      <ellipse cx="186" cy="${rightArmY}" rx="18" ry="13" fill="#eab308" stroke="#713f12" stroke-width="3.5"/>
    </svg>`,
  );
}

/**
 * 1. 专属形象（Naiwa Character Skins）
 * - `naiwa-classic`: 魔性黄皮绿凸眼大奶蛙（暖奶黄皮 + 翠绿凸眼巩膜 + 梨形奶白大肚皮 + 魔性大阔嘴）
 * - `mini-naiwa`: 校园小奶蛙（柠檬奶油黄 + 粉扑扑腮帮 + 呆萌微吐舌小蛙）
 * - `milk-frog`: 亚马逊蓝趾牛奶蛙 Trachycephalus resinifictrix（乳白釉底 + 可可棕迷彩纹 + 金色星芒瞳 + 蓝血天蓝脚趾吸盘）
 * - `naiwa-art-2d`: 赛博艺术馆 2D 贴图包奶蛙（内联零外链安全 SVG Base64 7 帧图集）
 */
export const NAIWA_SKINS: readonly CatSkinConfig[] = [
  {
    id: 'naiwa-classic',
    name: '魔性大奶蛙',
    emoji: '🐸',
    builtin: false,
    speciesArchetype: 'frog',
    pattern: 'tuxedo',
    furColor: '#f7d44c',
    furSecondaryColor: '#eab308',
    outlineColor: '#6b4c12',
    legLineColor: 'rgba(107, 76, 18, 0.58)',
    bellyBibColor: '#fffbeb',
    earOuterColor: '#f7d44c',
    earInnerColor: '#bef264',
    tailColor: '#f7d44c',
    tailTipColor: '#eab308',
    eyeColorTop: '#52e024',
    eyeColorBottom: '#bef264',
    pupilColor: '#111827',
    pupilShape: 'round',
    pupilScale: 0.74,
    eyeCatchlight: true,
    eyeRimColor: 'rgba(54, 83, 20, 0.85)',
    squintColor: '#365314',
    noseShape: 'none',
    mouthShape: 'smile',
    mouthScale: 1.68,
    mouthColor: '#7c2d12',
    blushColor: '#fb7185',
    blushAlways: true,
    blushScale: 1.22,
    whiskerLength: 0.0,
    faceShape: 'wide',
    headWidth: 1.28,
    jawSquareness: 0.34,
    eyeScale: 1.32,
    eyeSpacing: 1.22,
    eyeOffsetY: -0.72,
    bodyChubbiness: 1.24,
    armColor: '#eab308',
    pawColor: '#fde047',
    pawOutlineColor: '#6b4c12',
    accentColor: '#ffe14d',
    accentSideColor: '#65a30d',
    earSpring: {
      stiffness: 2.8,
      dragForce: 0.65,
      gravityPower: 0.08,
      center: 'head',
    },
    spots: [
      { part: 'body', x: 0.0, y: 0.24, rx: 34, ry: 30, color: '#fffbeb', opacity: 0.94 },
      { part: 'head', x: -0.62, y: 0.16, rx: 14, ry: 10, color: '#fde047', opacity: 0.82 },
      { part: 'head', x: 0.62, y: 0.16, rx: 14, ry: 10, color: '#fde047', opacity: 0.82 },
    ],
  },
  {
    id: 'mini-naiwa',
    name: '校园小奶蛙',
    emoji: '🐣',
    builtin: false,
    speciesArchetype: 'frog',
    pattern: 'tuxedo',
    furColor: '#fde047',
    furSecondaryColor: '#facc15',
    outlineColor: '#713f12',
    legLineColor: 'rgba(113, 63, 18, 0.52)',
    bellyBibColor: '#fefce8',
    earOuterColor: '#fde047',
    earInnerColor: '#d9f99d',
    tailColor: '#fde047',
    tailTipColor: '#facc15',
    eyeColorTop: '#65a30d',
    eyeColorBottom: '#d9f99d',
    pupilColor: '#0f172a',
    pupilShape: 'round',
    pupilScale: 0.94,
    eyeCatchlight: true,
    eyeRimColor: 'rgba(54, 83, 20, 0.80)',
    squintColor: '#3f6212',
    noseShape: 'none',
    mouthShape: 'blep',
    mouthScale: 1.44,
    mouthColor: '#7c2d12',
    blushColor: '#fda4af',
    blushAlways: true,
    blushScale: 1.35,
    whiskerLength: 0.0,
    faceShape: 'wide',
    headWidth: 1.22,
    jawSquareness: 0.24,
    eyeScale: 1.36,
    eyeSpacing: 1.18,
    eyeOffsetY: -0.66,
    bodyChubbiness: 1.18,
    armColor: '#facc15',
    pawColor: '#fef08a',
    pawOutlineColor: '#713f12',
    accentColor: '#bef264',
    accentSideColor: '#4d7c0f',
    earSpring: {
      stiffness: 2.4,
      dragForce: 0.58,
      gravityPower: 0.10,
      center: 'head',
    },
    spots: [
      { part: 'body', x: 0.0, y: 0.26, rx: 30, ry: 26, color: '#fefce8', opacity: 0.95 },
    ],
  },
  {
    id: 'milk-frog',
    name: '亚马逊蓝趾牛奶蛙',
    emoji: '🩵',
    builtin: false,
    speciesArchetype: 'frog',
    pattern: 'bicolor',
    furColor: '#f1f5f9',
    furSecondaryColor: '#cbd5e1',
    outlineColor: '#334155',
    legLineColor: 'rgba(51, 65, 85, 0.62)',
    maskColor: '#4a2e22',
    bellyBibColor: '#f8fafc',
    earOuterColor: '#f1f5f9',
    earInnerColor: '#bae6fd',
    tailColor: '#e2e8f0',
    tailTipColor: '#38bdf8',
    eyeColorTop: '#d97706',
    eyeColorBottom: '#fde047',
    pupilColor: '#0f172a',
    pupilShape: 'star',
    pupilScale: 1.04,
    eyeCatchlight: true,
    eyeRimColor: 'rgba(30, 41, 59, 0.88)',
    squintColor: '#1e293b',
    noseShape: 'none',
    mouthShape: 'smile',
    mouthScale: 1.52,
    mouthColor: '#0284c7',
    blushColor: '#7dd3fc',
    blushAlways: true,
    blushScale: 1.10,
    whiskerLength: 0.0,
    faceShape: 'wide',
    headWidth: 1.25,
    jawSquareness: 0.30,
    eyeScale: 1.28,
    eyeSpacing: 1.20,
    eyeOffsetY: -0.68,
    bodyChubbiness: 1.20,
    armColor: '#e2e8f0',
    pawColor: '#38bdf8',
    pawOutlineColor: '#0369a1',
    accentColor: '#38bdf8',
    accentSideColor: '#0284c7',
    earSpring: {
      stiffness: 3.1,
      dragForce: 0.72,
      gravityPower: 0.05,
      center: 'head',
    },
    spots: [
      { part: 'head', x: 0.0, y: -0.36, rx: 28, ry: 11, color: '#4a2e22', opacity: 0.90 },
      { part: 'body', x: -0.44, y: -0.18, rx: 24, ry: 12, rotation: -0.25, color: '#4a2e22', opacity: 0.88 },
      { part: 'body', x: 0.44, y: -0.18, rx: 24, ry: 12, rotation: 0.25, color: '#4a2e22', opacity: 0.88 },
      { part: 'body', x: -0.38, y: 0.32, rx: 20, ry: 11, rotation: 0.20, color: '#5c3a2b', opacity: 0.84 },
      { part: 'body', x: 0.38, y: 0.32, rx: 20, ry: 11, rotation: -0.20, color: '#5c3a2b', opacity: 0.84 },
      { part: 'leftArm', x: 0.48, y: 0.0, rx: 9, ry: 6, color: '#4a2e22', opacity: 0.86 },
      { part: 'rightArm', x: 0.48, y: 0.0, rx: 9, ry: 6, color: '#4a2e22', opacity: 0.86 },
    ],
  },
  {
    id: 'naiwa-art-2d',
    name: '奶蛙博物馆画中蛙',
    emoji: '🖼️',
    builtin: false,
    speciesArchetype: 'frog',
    furColor: '#f7d44c',
    eyeColorTop: '#52e024',
    accentColor: '#ffe14d',
    accentSideColor: '#65a30d',
    earSpring: {
      stiffness: 2.6,
      dragForce: 0.60,
      gravityPower: 0.06,
      center: 'head',
    },
    spritePack: {
      idle: buildNaiwaMuseumSvgFrame('idle'),
      leftPaw: buildNaiwaMuseumSvgFrame('left'),
      rightPaw: buildNaiwaMuseumSvgFrame('right'),
      bothPaws: buildNaiwaMuseumSvgFrame('both'),
      blink: buildNaiwaMuseumSvgFrame('blink'),
      happy: buildNaiwaMuseumSvgFrame('happy'),
      sleep: buildNaiwaMuseumSvgFrame('sleep'),
      anchor: [0.5, 0.92],
      slots: {
        head_top: [0, -0.78],
        eyes: [0, -0.62],
        neck: [0, -0.36],
      },
    },
  },
  {
    id: 'sprout-pond-naiwa',
    name: '荷塘嫩芽奶蛙',
    emoji: '🌿',
    builtin: false,
    speciesArchetype: 'frog',
    pattern: 'tuxedo',
    furColor: '#a3e635',
    furSecondaryColor: '#65a30d',
    outlineColor: '#365314',
    legLineColor: 'rgba(54, 83, 20, 0.58)',
    bellyBibColor: '#f7fee7',
    earOuterColor: '#a3e635',
    earInnerColor: '#fef08a',
    tailColor: '#a3e635',
    tailTipColor: '#65a30d',
    eyeColorTop: '#fde047',
    eyeColorBottom: '#bef264',
    pupilColor: '#111827',
    pupilShape: 'round',
    pupilScale: 0.78,
    eyeCatchlight: true,
    eyeRimColor: 'rgba(26, 46, 5, 0.85)',
    squintColor: '#365314',
    noseShape: 'none',
    mouthShape: 'smile',
    mouthScale: 1.65,
    mouthColor: '#365314',
    blushColor: '#fda4af',
    blushAlways: true,
    blushScale: 1.20,
    whiskerLength: 0.0,
    faceShape: 'wide',
    headWidth: 1.28,
    jawSquareness: 0.32,
    eyeScale: 1.34,
    eyeSpacing: 1.22,
    eyeOffsetY: -0.72,
    bodyChubbiness: 1.24,
    armColor: '#84cc16',
    pawColor: '#bef264',
    pawOutlineColor: '#365314',
    accentColor: '#bef264',
    accentSideColor: '#4d7c0f',
    earSpring: {
      stiffness: 2.8,
      dragForce: 0.65,
      gravityPower: 0.08,
      center: 'head',
    },
    spots: [
      { part: 'body', x: 0.0, y: 0.24, rx: 34, ry: 30, color: '#f7fee7', opacity: 0.94 },
    ],
  },
];

/**
 * 2. 专属动作（Naiwa Soul Action Timelines）
 */
export const NAIWA_ACTION_PRESETS: readonly CustomActionDef[] = [
  {
    id: 'naiwa-belly-laugh',
    name: '捧腹颠肚魔性狂笑',
    durationMs: 760,
    loop: true,
    maxCycles: 5,
    priority: 26,
    tracks: {
      bodyPosY: [
        { atMs: 0, value: 0.0, easing: 'easeOut' },
        { atMs: 140, value: 0.38, easing: 'easeOut' },
        { atMs: 280, value: -0.06, easing: 'easeIn' },
        { atMs: 440, value: 0.42, easing: 'easeOut' },
        { atMs: 600, value: -0.04, easing: 'easeIn' },
        { atMs: 760, value: 0.0, easing: 'easeOut' },
      ],
      bodyRotX: [
        { atMs: 0, value: 0.0 },
        { atMs: 190, value: -0.09, easing: 'easeOut' },
        { atMs: 460, value: -0.11, easing: 'easeInOut' },
        { atMs: 760, value: 0.0, easing: 'easeIn' },
      ],
      bodyRotZ: [
        { atMs: 0, value: 0.0 },
        { atMs: 190, value: 0.18, easing: 'easeInOut' },
        { atMs: 520, value: -0.18, easing: 'easeInOut' },
        { atMs: 760, value: 0.0 },
      ],
      headRotX: [
        { atMs: 0, value: 0.0 },
        { atMs: 160, value: -0.25, easing: 'easeOut' },
        { atMs: 360, value: -0.12, easing: 'easeInOut' },
        { atMs: 540, value: -0.26, easing: 'easeOut' },
        { atMs: 760, value: 0.0, easing: 'easeIn' },
      ],
      headRotZ: [
        { atMs: 0, value: 0.0 },
        { atMs: 220, value: -0.22, easing: 'easeInOut' },
        { atMs: 540, value: 0.22, easing: 'easeInOut' },
        { atMs: 760, value: 0.0 },
      ],
      pawLPress: [
        { atMs: 0, value: 0.2 },
        { atMs: 150, value: 1.0 },
        { atMs: 320, value: 0.15 },
        { atMs: 500, value: 1.0 },
        { atMs: 760, value: 0.0 },
      ],
      pawRPress: [
        { atMs: 0, value: 0.9 },
        { atMs: 180, value: 0.15 },
        { atMs: 380, value: 1.0 },
        { atMs: 580, value: 0.2 },
        { atMs: 760, value: 0.0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0.0 },
        { atMs: 160, value: 0.04 },
        { atMs: 620, value: 0.04 },
        { atMs: 760, value: 0.0 },
      ],
    },
    events: [
      { atMs: 120, particle: 'sparkle', sound: 'chirp', count: 6 },
      { atMs: 420, particle: 'music-note', sound: 'tap', count: 4 },
    ],
  },
  {
    id: 'naiwa-deadpan-stare',
    name: '死鱼眼直勾勾盯人',
    durationMs: 2200,
    loop: false,
    priority: 28,
    tracks: {
      bodyPosZ: [
        { atMs: 0, value: 0.0 },
        { atMs: 480, value: 0.44, easing: 'easeOut' },
        { atMs: 1780, value: 0.44 },
        { atMs: 2200, value: 0.0, easing: 'easeInOut' },
      ],
      bodyPosY: [
        { atMs: 0, value: 0.0 },
        { atMs: 480, value: -0.06, easing: 'easeOut' },
        { atMs: 1780, value: -0.06 },
        { atMs: 2200, value: 0.0 },
      ],
      headRotX: [
        { atMs: 0, value: 0.0 },
        { atMs: 460, value: 0.14, easing: 'easeOut' },
        { atMs: 1800, value: 0.14 },
        { atMs: 2200, value: 0.0 },
      ],
      headRotZ: [
        { atMs: 0, value: 0.0 },
        { atMs: 520, value: 0.16, easing: 'easeOut' },
        { atMs: 1300, value: -0.10, easing: 'easeInOut' },
        { atMs: 1820, value: 0.12, easing: 'easeInOut' },
        { atMs: 2200, value: 0.0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0.0 },
        { atMs: 320, value: 0.68, easing: 'easeOut' },
        { atMs: 1920, value: 0.68 },
        { atMs: 2200, value: 0.0, easing: 'easeIn' },
      ],
    },
    events: [
      { atMs: 420, particle: 'anger-vein', sound: 'yowl', count: 2 },
      { atMs: 1350, particle: 'steam', count: 3 },
    ],
  },
  {
    id: 'naiwa-dizzy-spin',
    name: '奶蛙晃晕转圈圈',
    durationMs: 920,
    loop: true,
    maxCycles: 4,
    priority: 30,
    tracks: {
      bodyRotY: [
        { atMs: 0, value: 0.0 },
        { atMs: 230, value: 0.68, easing: 'easeInOut' },
        { atMs: 460, value: 0.0, easing: 'easeInOut' },
        { atMs: 690, value: -0.68, easing: 'easeInOut' },
        { atMs: 920, value: 0.0, easing: 'easeInOut' },
      ],
      bodyRotZ: [
        { atMs: 0, value: 0.24 },
        { atMs: 230, value: 0.0 },
        { atMs: 460, value: -0.24 },
        { atMs: 690, value: 0.0 },
        { atMs: 920, value: 0.24 },
      ],
      bodyPosX: [
        { atMs: 0, value: -0.16 },
        { atMs: 460, value: 0.16, easing: 'easeInOut' },
        { atMs: 920, value: -0.16, easing: 'easeInOut' },
      ],
      bodyPosY: [
        { atMs: 0, value: 0.05 },
        { atMs: 230, value: 0.24, easing: 'easeOut' },
        { atMs: 460, value: 0.04 },
        { atMs: 690, value: 0.24, easing: 'easeOut' },
        { atMs: 920, value: 0.05 },
      ],
      headRotZ: [
        { atMs: 0, value: -0.32 },
        { atMs: 460, value: 0.32, easing: 'easeInOut' },
        { atMs: 920, value: -0.32, easing: 'easeInOut' },
      ],
      pawLPress: [
        { atMs: 0, value: 0.85 },
        { atMs: 460, value: 0.1 },
        { atMs: 920, value: 0.85 },
      ],
      pawRPress: [
        { atMs: 0, value: 0.1 },
        { atMs: 460, value: 0.85 },
        { atMs: 920, value: 0.1 },
      ],
    },
    events: [
      { atMs: 200, particle: 'sparkle', sound: 'chirp', count: 5 },
      { atMs: 660, particle: 'sparkle', count: 4 },
    ],
  },
  {
    id: 'naiwa-campus-standee',
    name: '高校奶蛙立牌摇',
    durationMs: 1100,
    loop: true,
    maxCycles: 3,
    priority: 22,
    tracks: {
      bodyPosX: [
        { atMs: 0, value: 0.0 },
        { atMs: 260, value: -0.26, easing: 'linear' },
        { atMs: 560, value: 0.26, easing: 'linear' },
        { atMs: 820, value: 0.0, easing: 'easeOut' },
        { atMs: 1100, value: 0.0 },
      ],
      bodyRotZ: [
        { atMs: 0, value: 0.0 },
        { atMs: 260, value: 0.20 },
        { atMs: 560, value: -0.20 },
        { atMs: 820, value: 0.0 },
        { atMs: 1100, value: 0.0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0.15 },
        { atMs: 800, value: 0.52 },
        { atMs: 1100, value: 0.15 },
      ],
    },
    events: [{ atMs: 820, particle: 'heart', sound: 'tap', count: 3 }],
  },
];

/**
 * 3. 专属配件与桌面道具（Naiwa Accessories & Desk Props — each strictly 1..=24 primitives）
 */
export const NAIWA_ACCESSORIES: readonly AccessoryDef[] = [
  {
    id: 'naiwa-beret-gold',
    name: '奶蛙艺术馆金星贝雷帽',
    slot: 'head_top',
    steam: false,
    primitives: [
      { kind: 'sphere', color: '#65a30d', pos: [0.05, 0.07, 0.0], rot: [0, 0, -0.20], scale: [0.32, 0.12, 0.30] },
      { kind: 'cylinder', color: '#3f6212', pos: [0, 0.018, 0], scale: [0.24, 0.032, 0.24] },
      { kind: 'cylinder', color: '#365314', pos: [0.06, 0.155, 0], scale: [0.022, 0.055, 0.022] },
      { kind: 'sphere', color: '#fde047', pos: [-0.12, 0.08, 0.21], scale: [0.042, 0.042, 0.024] },
      { kind: 'cone', color: '#facc15', pos: [-0.12, 0.11, 0.22], scale: [0.030, 0.050, 0.020] },
    ],
  },
  {
    id: 'naiwa-goggle-shades',
    name: '魔性蛙眼炫彩墨镜',
    slot: 'eyes',
    steam: false,
    primitives: [
      { kind: 'torus', color: '#a3e635', pos: [-0.26, 0.06, 0.06], scale: [0.14, 0.14, 0.036] },
      { kind: 'torus', color: '#a3e635', pos: [0.26, 0.06, 0.06], scale: [0.14, 0.14, 0.036] },
      { kind: 'sphere', color: '#1e1b4b', pos: [-0.26, 0.06, 0.055], scale: [0.125, 0.125, 0.022], opacity: 0.88 },
      { kind: 'sphere', color: '#1e1b4b', pos: [0.26, 0.06, 0.055], scale: [0.125, 0.125, 0.022], opacity: 0.88 },
      { kind: 'box', color: '#fde047', pos: [0, 0.07, 0.065], scale: [0.24, 0.028, 0.025] },
      { kind: 'box', color: '#ffffff', pos: [-0.29, 0.09, 0.076], rot: [0, 0, 0.35], scale: [0.06, 0.022, 0.01] },
      { kind: 'box', color: '#ffffff', pos: [0.23, 0.09, 0.076], rot: [0, 0, 0.35], scale: [0.06, 0.022, 0.01] },
    ],
  },
  {
    id: 'naiwa-sea-salt-bib',
    name: '海盐奶黄口水巾',
    slot: 'neck',
    steam: false,
    primitives: [
      { kind: 'torus', color: '#38bdf8', pos: [0, 0.01, -0.03], rot: [Math.PI / 2, 0, 0], scale: [0.35, 0.33, 0.09] },
      { kind: 'cone', color: '#bae6fd', pos: [0, -0.10, 0.25], rot: [Math.PI, 0, 0], scale: [0.16, 0.18, 0.04] },
      { kind: 'sphere', color: '#fde047', pos: [0, -0.04, 0.27], scale: [0.045, 0.045, 0.035] },
      { kind: 'sphere', color: '#84cc16', pos: [0, -0.12, 0.265], scale: [0.028, 0.028, 0.024] },
    ],
  },
  {
    id: 'naiwa-lemon-tea',
    name: '手打暴打柠檬茶',
    slot: 'desk_left',
    steam: false,
    primitives: [
      { kind: 'cylinder', color: '#ecfccb', pos: [0, 0.135, 0], scale: [0.112, 0.25, 0.112], opacity: 0.86 },
      { kind: 'cylinder', color: '#bef264', pos: [0, 0.105, 0], scale: [0.098, 0.17, 0.098], opacity: 0.92 },
      { kind: 'cylinder', color: '#65a30d', pos: [-0.02, 0.09, 0.04], rot: [0.45, 0.2, 0.3], scale: [0.065, 0.018, 0.065] },
      { kind: 'cylinder', color: '#84cc16', pos: [0.03, 0.15, -0.02], rot: [-0.35, 0, -0.4], scale: [0.062, 0.018, 0.062] },
      { kind: 'box', color: '#ffffff', pos: [-0.03, 0.17, 0.03], rot: [0.2, 0.4, 0.1], scale: [0.042, 0.042, 0.042], opacity: 0.78 },
      { kind: 'box', color: '#ffffff', pos: [0.03, 0.12, 0.04], rot: [-0.3, 0.2, 0.2], scale: [0.038, 0.038, 0.038], opacity: 0.78 },
      { kind: 'cylinder', color: '#fde047', pos: [0, 0.262, 0], scale: [0.118, 0.022, 0.118] },
      { kind: 'cylinder', color: '#4d7c0f', pos: [0.025, 0.31, 0], rot: [0, 0, -0.16], scale: [0.020, 0.17, 0.020] },
      { kind: 'torus', color: '#facc15', pos: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0], scale: [0.114, 0.114, 0.03] },
    ],
  },
  {
    id: 'naiwa-sea-salt-cap',
    name: '海盐芝士奶盖杯',
    slot: 'desk_right',
    steam: true,
    primitives: [
      { kind: 'cylinder', color: '#7dd3fc', pos: [0, 0.125, 0], scale: [0.11, 0.22, 0.11], opacity: 0.90 },
      { kind: 'cylinder', color: '#fffbeb', pos: [0, 0.225, 0], scale: [0.112, 0.065, 0.112] },
      { kind: 'sphere', color: '#ffffff', pos: [0, 0.255, 0], scale: [0.108, 0.048, 0.108] },
      { kind: 'cylinder', color: '#0284c7', pos: [-0.02, 0.30, 0.01], rot: [0, 0, 0.14], scale: [0.018, 0.16, 0.018] },
      { kind: 'sphere', color: '#4a2e22', pos: [-0.035, 0.275, 0.035], scale: [0.018, 0.018, 0.018] },
      { kind: 'sphere', color: '#4a2e22', pos: [0.035, 0.272, 0.025], scale: [0.016, 0.016, 0.016] },
      { kind: 'sphere', color: '#fde047', pos: [0.0, 0.28, -0.03], scale: [0.020, 0.020, 0.020] },
      { kind: 'torus', color: '#38bdf8', pos: [0, 0.19, 0], rot: [Math.PI / 2, 0, 0], scale: [0.113, 0.113, 0.024] },
    ],
  },
  {
    id: 'naiwa-big-enter',
    name: '奶蛙解压大回车键',
    slot: 'desk_right',
    steam: false,
    primitives: [
      { kind: 'box', color: '#713f12', pos: [0, 0.024, 0], scale: [0.28, 0.045, 0.22] },
      { kind: 'box', color: '#fde047', pos: [0, 0.082, 0], scale: [0.24, 0.095, 0.185] },
      { kind: 'box', color: '#84cc16', pos: [0, 0.132, 0], scale: [0.21, 0.022, 0.155] },
      { kind: 'box', color: '#ffffff', pos: [0.05, 0.146, -0.01], scale: [0.022, 0.008, 0.075] },
      { kind: 'box', color: '#ffffff', pos: [0.0, 0.146, 0.025], scale: [0.11, 0.008, 0.022] },
      { kind: 'cone', color: '#ffffff', pos: [-0.065, 0.146, 0.025], rot: [0, 0, Math.PI / 2], scale: [0.024, 0.036, 0.012] },
    ],
  },
];

/**
 * 5. 奶蛙主题键盘配色与外观预设（Naiwa Keyboard Themes）
 */
export const NAIWA_KEYBOARD_THEMES: Record<string, KeyboardColorTheme> = {
  'naiwa-avocado-pudding': {
    id: 'naiwa-avocado-pudding',
    name: '奶黄×牛油果绿果冻布丁',
    chassisColor: '#365314',
    bezelColor: '#65a30d',
    plateColor: '#bef264',
    keySideBase: '#fde047',
    keySideMod: '#84cc16',
    keySideAccent: '#f97316',
    keyTopTint: '#fef9c3',
    accentPrimary: '#ffe14d',
    accentSecondary: '#84cc16',
  },
  'lotus-pond-moa': {
    id: 'lotus-pond-moa',
    name: '荷塘嫩芽MOA布丁键盘',
    chassisColor: '#14532d',
    bezelColor: '#22c55e',
    plateColor: '#bbf7d0',
    keySideBase: '#86efac',
    keySideMod: '#4ade80',
    keySideAccent: '#fde047',
    keyTopTint: '#f0fdf4',
    accentPrimary: '#4ade80',
    accentSecondary: '#fde047',
  },
  'milk-frog-glacier': {
    id: 'milk-frog-glacier',
    name: '乳白×蓝趾可可复古圆键',
    chassisColor: '#3e2723',
    bezelColor: '#cbd5e1',
    plateColor: '#0f172a',
    keySideBase: '#e2e8f0',
    keySideMod: '#38bdf8',
    keySideAccent: '#0284c7',
    keyTopTint: '#f8fafc',
    accentPrimary: '#38bdf8',
    accentSecondary: '#0284c7',
  },
  'naiwa-cyber-ergo': {
    id: 'naiwa-cyber-ergo',
    name: '赛博青柠分体人体工学',
    chassisColor: '#1a2e05',
    bezelColor: '#3f6212',
    plateColor: '#14532d',
    keySideBase: '#365314',
    keySideMod: '#4d7c0f',
    keySideAccent: '#a3e635',
    keyTopTint: '#ecfccb',
    accentPrimary: '#a3e635',
    accentSecondary: '#fde047',
  },
};

export interface NaiwaStudioPackManifest {
  version: string;
  edition: string;
  skin: CatSkinConfig;
  companionSkins: CatSkinConfig[];
  customActions: CustomActionDef[];
  customAccessories: AccessoryDef[];
  equippedAccessories: EquippedAccessoriesMap;
  keyboardTheme: {
    layout: KeyboardLayoutId;
    profile: KeyboardProfileId;
    vfx: KeyboardVfxId;
    paletteId: string;
  };
  keyRotations: Array<{ id: string; r: number; rx: number; ry: number }>;
}

export function buildNaiwaStudioPack(): NaiwaStudioPackManifest {
  return {
    version: '1.0.0',
    edition: 'KuroCat · Naiwa Edition',
    skin: NAIWA_SKINS[0],
    companionSkins: [NAIWA_SKINS[1], NAIWA_SKINS[2], NAIWA_SKINS[3], NAIWA_SKINS[4]],
    customActions: [...NAIWA_ACTION_PRESETS],
    customAccessories: [...NAIWA_ACCESSORIES],
    equippedAccessories: {
      head_top: 'naiwa-beret-gold',
      eyes: 'naiwa-goggle-shades',
      neck: 'naiwa-sea-salt-bib',
      desk_left: 'naiwa-lemon-tea',
      desk_right: 'naiwa-sea-salt-cap',
    },
    keyboardTheme: {
      layout: '65',
      profile: 'crystal-pudding',
      vfx: 'ripple-shockwave',
      paletteId: 'naiwa-avocado-pudding',
    },
    keyRotations: [
      { id: 'lalt', r: 12, rx: 3.9, ry: 3.65 },
      { id: 'lctrl', r: 22, rx: 5.0, ry: 3.75 },
      { id: 'space', r: 30, rx: 6.2, ry: 3.88 },
      { id: 'enter', r: -30, rx: 8.28, ry: 3.88 },
      { id: 'rctrl', r: -22, rx: 9.5, ry: 3.75 },
      { id: 'ralt', r: -12, rx: 10.6, ry: 3.65 },
    ],
  };
}
