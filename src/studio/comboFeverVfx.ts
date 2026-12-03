// Deterministic 2D Studio Keycap & Manga Callout Overlay (V5 Clean Aesthetic Edition)
// Strict Aesthetic Principles (aligned to ref_sheet_1.png & ref_sheet_2.png):
// 1. ZERO foreground polygon auras, ZERO grey pentagon rocks, ZERO 2D clip-art eye banners!
//    (All flame aura & shockwave lighting now renders in 3D WebGL BEHIND Naiwa via depth buffer!)
// 2. Crisp, compact white tactile PBT keycaps (~54px @ 1080p, 36px @ 720p) floating neatly right above the keyboard
//    with ZERO dashed connector strings and ZERO corner pill tags — keeping Naiwa's body & face 100% unobstructed!
// 3. Classic, razor-sharp manga typography ('LV.1', 'LV.2', 'LV.3 MAX!', '極·限界突破!!', 'ゴゴゴッ!!') + '💢' temple vein mark & typing pop-sparks!

import { type LimbEffectorId } from './chordLimbAllocator.ts';

export type ComboFeverTier = 0 | 1 | 2 | 3;
export type AuraThemeId = 'violet-limit' | 'emerald-gold';

export interface ScreenPt {
  x: number;
  y: number;
}

export interface KeyPopupItem {
  id: number;
  keyId: string;
  label: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  age: number;
  dur: number;
  held: boolean;
  accent: 'orange' | 'mod' | 'normal';
  effector: LimbEffectorId | 'shockwave';
  seed: number;
}

export interface HeldKeyVisualInput {
  keyId: string;
  label: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  accent: 'orange' | 'mod' | 'normal';
  effector: LimbEffectorId | 'shockwave';
}

export interface MangaCalloutItem {
  id: number;
  text: string;
  normX: number;
  liftPx: number;
  tiltRad: number;
  age: number;
  dur: number;
  tier: ComboFeverTier;
}

export interface ChassisSparkItem {
  xNorm: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  dur: number;
  rot: number;
}

export interface ImpactBurstItem {
  normX: number;
  normY: number;
  age: number;
  dur: number;
  rays: number;
  scale: number;
}

const MANGA_SFX_LV1 = ['ゴッ!', 'パチッ!', 'タタッ!'] as const;
const MANGA_SFX_LV2 = ['バチバチッ!!', 'ゴゴゴッ!!'] as const;
const MANGA_SFX_LV3 = ['キィィィン!!', 'ゴゴゴッ!!', 'バチバチッ!!'] as const;
const SPARK_COLORS = ['#e879f9', '#c084fc', '#f0abfc', '#fde047', '#ffffff'] as const;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatReadableKeyLabel(raw: string, keyId?: string): string {
  if (keyId === 'SPACE' || raw === '␣' || raw === '━━━━') return 'Space';
  if (keyId === 'ENTER' || raw === '↵') return '↵';
  if (keyId === 'NUMENTER' || raw === 'Num↵') return 'Num↵';
  if (keyId === 'BACKSPACE' || raw === '⌫') return '⌫';
  if (keyId === 'LSHIFT' || keyId === 'RSHIFT' || raw === '⇧') return 'Shift';
  if (keyId === 'ESC') return 'Esc';
  return raw;
}

export const COMBO_FEVER_CONFIG = {
  // 提高满值连击数与各档位阈值、缩短停顿宽限，避免日常敲字轻易进入「極·限界突破!!」
  maxHits: 72,
  lv1Energy: 0.25, // 约 18 连击
  lv2Energy: 0.62, // 约 45 连击
  lv3Energy: 0.95, // 约 69 连击
  decayGraceSec: 0.95,
  decayRatePerSec: 0.42,
} as const;

function resolveComboTier(energy: number): ComboFeverTier {
  return energy >= COMBO_FEVER_CONFIG.lv3Energy
    ? 3
    : energy >= COMBO_FEVER_CONFIG.lv2Energy
      ? 2
      : energy >= COMBO_FEVER_CONFIG.lv1Energy
        ? 1
        : 0;
}

export class ComboFeverController {
  public combo = 0;
  public energy = 0;
  public displayEnergy = 0;
  public tier: ComboFeverTier = 0;
  public tier3Elapsed = 0;
  public timeSinceLastHit = 99;
  public simTime = 0;
  public theme: AuraThemeId = 'emerald-gold';

  public readonly popups: KeyPopupItem[] = [];
  public readonly callouts: MangaCalloutItem[] = [];
  public readonly sparks: ChassisSparkItem[] = [];
  public readonly bursts: ImpactBurstItem[] = [];

  private nextId = 1;
  private rng = mulberry32(20261202);

  public reset(): void {
    this.combo = 0;
    this.energy = 0;
    this.displayEnergy = 0;
    this.tier = 0;
    this.tier3Elapsed = 0;
    this.timeSinceLastHit = 99;
    this.simTime = 0;
    this.popups.length = 0;
    this.callouts.length = 0;
    this.sparks.length = 0;
    this.bursts.length = 0;
    this.nextId = 1;
    this.rng = mulberry32(20261202);
  }

  public recordKeyHit(
    label: string,
    worldPos: { x: number; y: number; z: number },
    opts?: {
      keyId?: string;
      accent?: 'orange' | 'mod' | 'normal';
      effector?: LimbEffectorId | 'shockwave';
      held?: boolean;
    }
  ): void {
    this.combo += 1;
    this.timeSinceLastHit = 0;

    this.energy = clamp(this.combo / COMBO_FEVER_CONFIG.maxHits, 0, 1);
    const prevTier = this.tier;
    this.tier = resolveComboTier(this.energy);

    const keyId = opts?.keyId ?? label;
    const readable = formatReadableKeyLabel(label, keyId);
    const existing = this.popups.find((p) => p.keyId === keyId);
    if (existing) {
      existing.age = 0;
      existing.held = Boolean(opts?.held);
      existing.effector = opts?.effector ?? existing.effector;
      existing.worldX = worldPos.x;
      existing.worldY = worldPos.y + 0.055;
      existing.worldZ = worldPos.z;
    } else {
      if (this.popups.length >= 7) {
        const idx = this.popups.findIndex((p) => !p.held);
        this.popups.splice(idx >= 0 ? idx : 0, 1);
      }
      this.popups.push({
        id: this.nextId++,
        keyId,
        label: readable,
        worldX: worldPos.x,
        worldY: worldPos.y + 0.055,
        worldZ: worldPos.z,
        age: 0,
        dur: 0.62,
        held: Boolean(opts?.held),
        accent: opts?.accent ?? 'normal',
        effector: opts?.effector ?? 'leftHand',
        seed: this.rng(),
      });
    }

    const tierUp = this.tier > prevTier && this.tier >= 1;
    if (tierUp || (this.tier >= 1 && this.combo % 6 === 0)) {
      const pool = this.tier === 3 ? MANGA_SFX_LV3 : this.tier === 2 ? MANGA_SFX_LV2 : MANGA_SFX_LV1;
      const text = pool[Math.floor(this.rng() * pool.length)];
      this.callouts.length = 0;
      this.callouts.push({
        id: this.nextId++,
        text,
        normX: (this.rng() - 0.5) * 0.16,
        liftPx: this.tier === 3 ? 44 : 32,
        tiltRad: -0.09 + this.rng() * 0.06,
        age: 0,
        dur: 0.65,
        tier: this.tier,
      });
    }

    // Subtle crisp manga pop-star beside Naiwa (matching ref_sheet_2.png right-flank spark!)
    if (this.tier >= 1 && (tierUp || this.combo % 5 === 0)) {
      if (this.bursts.length >= 1) this.bursts.shift();
      this.bursts.push({
        normX: 0.68 + this.rng() * 0.05,
        normY: 0.44 + this.rng() * 0.08,
        age: 0,
        dur: 0.36,
        rays: 9,
        scale: this.tier === 3 ? 0.86 : 0.68,
      });
    }

    if (this.tier >= 2) {
      const count = this.tier === 3 ? 6 : 3;
      for (let i = 0; i < count; i++) {
        if (this.sparks.length >= 36) this.sparks.shift();
        const xNorm = (this.rng() - 0.5) * 0.86;
        this.sparks.push({
          xNorm,
          vx: xNorm * 110 + (this.rng() - 0.5) * 65,
          vy: -35 - this.rng() * 85,
          color: SPARK_COLORS[Math.floor(this.rng() * SPARK_COLORS.length)],
          size: 3.0 + this.rng() * 3.5,
          age: 0,
          dur: 0.42 + this.rng() * 0.22,
          rot: this.rng() * Math.PI,
        });
      }
    }
  }

  public syncHeldKeys(heldList: readonly HeldKeyVisualInput[]): void {
    const heldMap = new Map<string, HeldKeyVisualInput>();
    for (const h of heldList) heldMap.set(h.keyId, h);

    if (heldList.length > 0) {
      this.timeSinceLastHit = 0;
    }

    if (heldList.length >= 2) {
      for (let i = this.popups.length - 1; i >= 0; i--) {
        if (!heldMap.has(this.popups[i].keyId)) this.popups.splice(i, 1);
      }
    }
    for (const p of this.popups) {
      const match = heldMap.get(p.keyId);
      if (match) {
        p.held = true;
        p.age = Math.min(p.age, 0.20);
        p.effector = match.effector;
        p.accent = match.accent;
        p.worldX = match.worldX;
        p.worldY = match.worldY + 0.055;
        p.worldZ = match.worldZ;
        heldMap.delete(p.keyId);
      } else if (p.held) {
        p.held = false;
        p.age = 0.26;
      }
    }

    for (const h of heldMap.values()) {
      this.popups.push({
        id: this.nextId++,
        keyId: h.keyId,
        label: formatReadableKeyLabel(h.label, h.keyId),
        worldX: h.worldX,
        worldY: h.worldY + 0.055,
        worldZ: h.worldZ,
        age: 0.08,
        dur: 0.62,
        held: true,
        accent: h.accent,
        effector: h.effector,
        seed: this.rng(),
      });
    }
  }

  public step(dt: number): void {
    const safeDt = clamp(dt, 0, 0.1);
    this.simTime += safeDt;
    if (this.tier === 3) this.tier3Elapsed += safeDt; else this.tier3Elapsed = 0;
    this.timeSinceLastHit += safeDt;

    if (this.timeSinceLastHit > COMBO_FEVER_CONFIG.decayGraceSec) {
      this.energy = Math.max(0, this.energy - safeDt * COMBO_FEVER_CONFIG.decayRatePerSec);
      if (this.energy <= 0.02) {
        this.combo = 0;
      } else {
        this.combo = Math.round(this.energy * COMBO_FEVER_CONFIG.maxHits);
      }
      this.tier = resolveComboTier(this.energy);
    }

    const rate = 1 - Math.exp(-14 * safeDt);
    this.displayEnergy += (this.energy - this.displayEnergy) * rate;

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const kp = this.popups[i];
      if (kp.held) {
        kp.age = Math.min(0.20, kp.age + safeDt);
      } else {
        kp.age += safeDt;
        if (kp.age >= kp.dur) this.popups.splice(i, 1);
      }
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].age += safeDt;
      if (this.callouts[i].age >= this.callouts[i].dur) this.callouts.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      this.sparks[i].age += safeDt;
      if (this.sparks[i].age >= this.sparks[i].dur) this.sparks.splice(i, 1);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].age += safeDt;
      if (this.bursts[i].age >= this.bursts[i].dur) this.bursts.splice(i, 1);
    }
  }

  public hasActiveVisuals(showKeyBubbles: boolean): boolean {
    if (this.tier >= 1) return true;
    if (this.callouts.length > 0 || this.sparks.length > 0 || this.bursts.length > 0) return true;
    return showKeyBubbles && this.popups.length > 0;
  }
}

export interface ComboRenderAnchors {
  kbQuad: [ScreenPt, ScreenPt, ScreenPt, ScreenPt];
  angerAnchor: ScreenPt;
  heroCenter: ScreenPt;
  projectWorld: (wx: number, wy: number, wz: number) => ScreenPt;
}

function lerpPt(a: ScreenPt, b: ScreenPt, t: number): ScreenPt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function drawSlantedBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  tiltRad: number,
  topHex: string,
  botHex: string,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.scale(scale, scale);
  ctx.transform(1, 0, -0.24, 1, 0, 0);
  ctx.font = `900 ${Math.round(fontSize)}px "Inter", "Noto Sans CJK SC", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 4;

  // Heavy anime 3D block drop-shadow extrusion (ref_sheet_2.png manga punch!)
  const extrude = Math.max(4, fontSize * 0.14);
  ctx.fillStyle = '#120624';
  ctx.strokeStyle = '#120624';
  ctx.lineWidth = Math.max(6, fontSize * 0.28);
  ctx.strokeText(text, extrude * 0.75, extrude);
  ctx.strokeText(text, 0, 0);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.2, fontSize * 0.085);
  ctx.strokeText(text, 0, 0);

  const g = ctx.createLinearGradient(0, -fontSize * 0.55, 0, fontSize * 0.55);
  g.addColorStop(0, topHex);
  g.addColorStop(0.55, botHex);
  g.addColorStop(1, '#fffbeb');
  ctx.fillStyle = g;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawComicAngerMark(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, pulse: number): void {
  ctx.save();
  ctx.translate(x, y);
  const sc = 1 + 0.10 * Math.sin(pulse * 14);
  ctx.scale(sc, sc);
  ctx.rotate(-0.12);
  ctx.lineCap = 'round';

  const drawCrux = () => {
    const r = radius;
    const g = r * 0.24;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(sx * g, sy * r);
      ctx.quadraticCurveTo(sx * g * 1.15, sy * g * 1.15, sx * r, sy * g);
      ctx.stroke();
    }
  };

  ctx.strokeStyle = '#18121e';
  ctx.lineWidth = radius * 0.46;
  drawCrux();

  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = radius * 0.25;
  drawCrux();
  ctx.restore();
}

// 模块级预分配缓冲与字宽缓存，消除 LV.3 MAX 雷电与按键气泡每帧 GC 分配
const KEYCAP_TEXT_WIDTH_CACHE = new Map<string, number>();
const LIGHTNING_BOLT_CONFIGS = [
  { ox: -205, oy: 45,  dx: -1.15, dy: -0.85, scale: 1.15 },
  { ox:  205, oy: 20,  dx:  1.20, dy: -0.80, scale: 1.10 },
  { ox: -245, oy: 155, dx: -1.30, dy:  0.15, scale: 0.95 },
  { ox:  235, oy: 145, dx:  1.25, dy:  0.18, scale: 0.95 },
  { ox: -160, oy: 205, dx:  1.45, dy:  0.08, scale: 0.80 },
] as const;
const LIGHTNING_PTS_X = new Float32Array(12);
const LIGHTNING_PTS_Y = new Float32Array(12);
const LIGHTNING_FORK_X = new Float32Array(4);
const LIGHTNING_FORK_Y = new Float32Array(4);
const LIGHTNING_LEFT_X = new Float32Array(12);
const LIGHTNING_LEFT_Y = new Float32Array(12);
const LIGHTNING_RIGHT_X = new Float32Array(12);
const LIGHTNING_RIGHT_Y = new Float32Array(12);

function measureKeycapTextWidth(ctx: CanvasRenderingContext2D, font: string, label: string): number {
  const key = `${font}|${label}`;
  let w = KEYCAP_TEXT_WIDTH_CACHE.get(key);
  if (w === undefined) {
    ctx.font = font;
    w = ctx.measureText(label).width;
    if (KEYCAP_TEXT_WIDTH_CACHE.size > 256) KEYCAP_TEXT_WIDTH_CACHE.clear();
    KEYCAP_TEXT_WIDTH_CACHE.set(key, w);
  }
  return w;
}

function drawSharpLightningFromBuffers(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  rootHalfW: number
): void {
  if (count < 2) return;
  const invLast = 1 / (count - 1);
  const buildRibbon = (scaleW: number) => {
    for (let i = 0; i < count; i++) {
      const u = i * invLast;
      const hw = rootHalfW * scaleW * Math.pow(1.0 - u, 1.25);
      const prevIdx = i > 0 ? i - 1 : 0;
      const nextIdx = i + 1 < count ? i + 1 : count - 1;
      const tx = xs[nextIdx] - xs[prevIdx];
      const ty = ys[nextIdx] - ys[prevIdx];
      const len = Math.hypot(tx, ty) + 1e-6;
      const nx = -ty / len;
      const ny = tx / len;
      LIGHTNING_LEFT_X[i] = xs[i] + nx * hw;
      LIGHTNING_LEFT_Y[i] = ys[i] + ny * hw;
      LIGHTNING_RIGHT_X[i] = xs[i] - nx * hw;
      LIGHTNING_RIGHT_Y[i] = ys[i] - ny * hw;
    }
    ctx.beginPath();
    ctx.moveTo(LIGHTNING_LEFT_X[0], LIGHTNING_LEFT_Y[0]);
    for (let i = 1; i < count; i++) ctx.lineTo(LIGHTNING_LEFT_X[i], LIGHTNING_LEFT_Y[i]);
    for (let i = count - 1; i >= 0; i--) ctx.lineTo(LIGHTNING_RIGHT_X[i], LIGHTNING_RIGHT_Y[i]);
    ctx.closePath();
  };
  buildRibbon(2.1);
  ctx.fillStyle = '#2e0854';
  ctx.fill();
  buildRibbon(1.4);
  ctx.fillStyle = '#d946ef';
  ctx.fill();
  buildRibbon(0.55);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

export function renderComboFeverOverlay2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  ctrl: ComboFeverController,
  anchors: ComboRenderAnchors
): void {
  ctx.clearRect(0, 0, width, height);

  const uiScale = clamp(height / 720, 0.75, 2.2);
  const [tl, tr] = anchors.kbQuad;
  const t = ctrl.simTime;
  const kbTopY = Math.min(tl.y, tr.y);

  // 1. Clustered Irregular Manga Focus Lines & Asymmetric Forked Lightning Bolts on LV.3 MAX!
  if (ctrl.tier === 3) {
    const cx = anchors.heroCenter.x;
    const cy = anchors.heroCenter.y;
    ctx.save();
    const maxR = Math.hypot(width, height) * 0.75;
    const innerR = Math.min(width, height) * 0.38;
    const lineRng = mulberry32(Math.floor(t * 10) * 31 + 7);
    for (let i = 0; i < 48; i++) {
      // Clustered irregular angular spacing & varied stroke weights (authentic manga ink focus lines!)
      const clusterBase = (Math.floor(i / 3) / 16) * Math.PI * 2;
      const a = clusterBase + (lineRng() - 0.5) * 0.14;
      // Leave bottom subtitle zone cleaner
      if (Math.sin(a) > 0.78 && Math.abs(Math.cos(a)) < 0.45) continue;
      const r0 = innerR * (0.86 + lineRng() * 0.34);
      const sp = 0.0022 + lineRng() * 0.0065;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a - sp) * maxR, cy + Math.sin(a - sp) * maxR);
      ctx.lineTo(cx + Math.cos(a + sp) * maxR, cy + Math.sin(a + sp) * maxR);
      ctx.closePath();
      ctx.fillStyle = i % 4 === 0 ? 'rgba(192, 38, 211, 0.18)' : 'rgba(30, 10, 60, 0.11)';
      ctx.fill();
    }

    const boltSeed = Math.floor(t * 14);
    // All origins placed strictly OUTSIDE Naiwa's head/eyes (|ox| >= 195) + 2 keyboard-skimming arcs!
    for (let b = 0; b < LIGHTNING_BOLT_CONFIGS.length; b++) {
      const cfg = LIGHTNING_BOLT_CONFIGS[b];
      const rng = mulberry32(boltSeed * 97 + b * 61 + 23);
      LIGHTNING_PTS_X[0] = cx + cfg.ox * uiScale;
      LIGHTNING_PTS_Y[0] = cy + cfg.oy * uiScale;
      for (let s = 1; s <= 6; s++) {
        const zig = (s % 2 === 0 ? 1 : -1) * (12 + rng() * 16);
        LIGHTNING_PTS_X[s] = LIGHTNING_PTS_X[s - 1] + (cfg.dx * 22 - cfg.dy * zig * 0.5) * cfg.scale * uiScale;
        LIGHTNING_PTS_Y[s] = LIGHTNING_PTS_Y[s - 1] + (cfg.dy * 22 + cfg.dx * zig * 0.5) * cfg.scale * uiScale;
      }
      drawSharpLightningFromBuffers(ctx, LIGHTNING_PTS_X, LIGHTNING_PTS_Y, 7, 4.2 * cfg.scale * uiScale);
      const fx0 = LIGHTNING_PTS_X[2];
      const fy0 = LIGHTNING_PTS_Y[2];
      LIGHTNING_FORK_X[0] = fx0;
      LIGHTNING_FORK_Y[0] = fy0;
      LIGHTNING_FORK_X[1] = fx0 + (cfg.dx * 20 + 18) * uiScale;
      LIGHTNING_FORK_Y[1] = fy0 + (cfg.dy * 14 - 22) * uiScale;
      LIGHTNING_FORK_X[2] = fx0 + (cfg.dx * 38 + 8) * uiScale;
      LIGHTNING_FORK_Y[2] = fy0 + (cfg.dy * 28 - 40) * uiScale;
      drawSharpLightningFromBuffers(ctx, LIGHTNING_FORK_X, LIGHTNING_FORK_Y, 3, 2.4 * cfg.scale * uiScale);
    }
    ctx.restore();
  }

  // Crisp White-Pink Impact Splash Burst when Frog Tongue first whips onto the 5th keycap (f4 whip_snap!)
  for (const kp of ctrl.popups) {
    if (kp.effector === 'tongue' && kp.age < 0.22) {
      const p = clamp(kp.age / 0.22, 0, 1);
      const hitScr = anchors.projectWorld(kp.worldX, kp.worldY - 0.04, kp.worldZ);
      ctx.save();
      ctx.translate(hitScr.x, hitScr.y);
      ctx.globalAlpha = 1.0 - p * 0.55;
      // Expanding oval shockwave ring on keycap surface
      ctx.beginPath();
      ctx.ellipse(0, 0, (16 + 26 * p) * uiScale, (8 + 13 * p) * uiScale, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3.2 * (1 - p * 0.5) * uiScale;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, (10 + 18 * p) * uiScale, (5 + 9 * p) * uiScale, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0 * uiScale;
      ctx.stroke();
      // 6 cute splash droplets radiating upward
      for (let d = 0; d < 6; d++) {
        const ang = -Math.PI * (0.12 + 0.76 * (d / 5));
        const dist = (14 + 24 * p) * uiScale;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist - 4 * uiScale, 2.8 * (1 - p * 0.4) * uiScale, 0, Math.PI * 2);
        ctx.fillStyle = d % 2 === 0 ? '#fda4af' : '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 2. Soft Luminous Rising Spark Motes (smooth radial glow flares, never jagged rectangles!)
  if (ctrl.sparks.length > 0) {
    ctx.save();
    for (const sp of ctrl.sparks) {
      const p = clamp(sp.age / sp.dur, 0, 1);
      const origin = lerpPt(tl, tr, sp.xNorm + 0.5);
      const sx = origin.x + sp.vx * sp.age * uiScale;
      const sy = origin.y + sp.vy * sp.age * uiScale;
      const rad = sp.size * uiScale * (1 - p * 0.4);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2.4);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, sp.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = (1 - p) * 0.88;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, rad * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Crisp Manga Pop-Star ('✵' right-flank accent matching ref_sheet_2.png!)
  for (const b of ctrl.bursts) {
    const p = clamp(b.age / b.dur, 0, 1);
    const bx = b.normX * width;
    const by = b.normY * height;
    const rad = (16 + 10 * Math.sin(p * Math.PI)) * b.scale * uiScale;
    ctx.save();
    ctx.translate(bx, by);
    ctx.globalAlpha = (1 - p * 0.8) * 0.85;
    ctx.beginPath();
    for (let i = 0; i < b.rays * 2; i++) {
      const a = (i / (b.rays * 2)) * Math.PI * 2 + 0.2;
      const r = i % 2 === 0 ? rad : rad * 0.44;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 2.0 * uiScale;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 4. Clean Studio Tactile Keycaps (matching ref_sheet_1.png: compact 38px@720p / 57px@1080p, crisp white face, subtle 3D bottom lip, ZERO dashed lines or corner pills!)
  if (ctrl.popups.length > 0) {
    const boxH = Math.round(38 * uiScale);
    const skirtH = Math.round(5 * uiScale);
    const rx = Math.round(8 * uiScale);
    const mainFontPx = Math.round(21 * uiScale);
    const subFontPx = Math.round(15 * uiScale);
    const minGap = Math.round(7 * uiScale);

    interface LayoutCard {
      kp: KeyPopupItem;
      rawX: number;
      x: number;
      y: number;
      w: number;
      popScale: number;
      alpha: number;
      fontPx: number;
    }

    const cards: LayoutCard[] = ctrl.popups.map((kp) => {
      const p = clamp(kp.age / kp.dur, 0, 1);
      const popScale = kp.held
        ? (kp.age < 0.12 ? 0.72 + (kp.age / 0.12) * 0.34 : 1.0 + 0.015 * Math.sin(t * 9 + kp.id))
        : (p < 0.14 ? 0.68 + (p / 0.14) * 0.40 : p < 0.30 ? 1.08 - ((p - 0.14) / 0.16) * 0.08 : 1.0);
      const alpha = kp.held ? 1.0 : p > 0.70 ? 1 - (p - 0.70) / 0.30 : 1.0;

      const isMultiChar = kp.label.length >= 3;
      const fontPx = isMultiChar ? subFontPx : mainFontPx;
      const fontSpec = `800 ${fontPx}px "Inter", "Noto Sans CJK SC", "Segoe UI", system-ui, sans-serif`;
      const textW = measureKeycapTextWidth(ctx, fontSpec, kp.label);
      const w = Math.max(Math.round(38 * uiScale), Math.ceil(textW + 18 * uiScale));

      const rawKeyScr = anchors.projectWorld(kp.worldX, kp.worldY, kp.worldZ);
      // Float compactly just above the pressed keycap (like ref_sheet_1.png!) so Naiwa's belly & face stay 100% clean!
      const floatLift = (kp.held ? 24 : 20 + kp.age * 22) * uiScale;
      const targetY = rawKeyScr.y - floatLift;

      return {
        kp,
        rawX: rawKeyScr.x,
        x: clamp(rawKeyScr.x, w * 0.5 + 16 * uiScale, width - w * 0.5 - 16 * uiScale),
        y: targetY,
        w,
        popScale,
        alpha,
        fontPx,
      };
    });

    cards.sort((a, b) => a.x - b.x);
    for (let iter = 0; iter < 5; iter++) {
      for (let i = 0; i < cards.length - 1; i++) {
        const A = cards[i];
        const B = cards[i + 1];
        const req = (A.w + B.w) * 0.5 + minGap;
        const dx = B.x - A.x;
        if (dx < req) {
          const push = (req - dx) * 0.5;
          A.x -= push;
          B.x += push;
        }
      }
      for (const c of cards) {
        c.x = clamp(c.x, c.rawX - 24 * uiScale, c.rawX + 24 * uiScale);
        c.x = clamp(c.x, c.w * 0.5 + 16 * uiScale, width - c.w * 0.5 - 16 * uiScale);
      }
    }

    for (const c of cards) {
      const { kp, x, y, w, popScale, alpha, fontPx } = c;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(x, y);
      ctx.scale(popScale, popScale);

      // Pure ref_sheet_1.png studio white keycap + crisp neutral silver-slate 3D lip!
      const skirtHex = '#cbd5e1';

      // Soft drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -boxH * 0.5 + skirtH + 2.5 * uiScale, w, boxH, rx);
      ctx.fill();

      // 3D Bottom Lip
      ctx.fillStyle = skirtHex;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2 * uiScale;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -boxH * 0.5 + skirtH, w, boxH, rx);
      ctx.fill();
      ctx.stroke();

      // Crisp Pure-White Keycap Face
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2 * uiScale;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -boxH * 0.5, w, boxH, rx);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${fontPx}px "Inter", "Noto Sans CJK SC", "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kp.label, 0, 1 * uiScale);

      ctx.restore();
    }
  }

  // 5. Flanking Manga Tier Badges & '💢' Temple Vein Mark (ref_sheet_2.png placement: neat & non-occluding!)
  if (ctrl.tier >= 1) {
    const tierBounce = 1 + 0.035 * Math.sin(t * 12);
    const badgeText = ctrl.tier === 3 ? 'LV.3 MAX!' : ctrl.tier === 2 ? 'LV.2' : 'LV.1';
    // Tightly anchored anime badges overlapping the outer flame silhouette + dynamic katakana SFX (ref_sheet_2.png composition!)
    const leftBadgeX = ctrl.tier === 3 ? width * 0.315 : width * 0.28;
    const badgeY = Math.min(height * 0.50, kbTopY - 95 * uiScale);

    drawSlantedBadge(
      ctx,
      badgeText,
      leftBadgeX,
      badgeY,
      (ctrl.tier === 3 ? 35 : 21) * uiScale,
      -0.11,
      '#fffbeb',
      ctrl.tier === 3 ? '#f59e0b' : '#fde047',
      tierBounce
    );

    if (ctrl.tier === 3) {
      const rightBadgeX = width * 0.695;
      drawSlantedBadge(
        ctx,
        '極·限界突破!!',
        rightBadgeX,
        badgeY - 6 * uiScale,
        36 * uiScale,
        0.10,
        '#fdf4ff',
        '#d946ef',
        1 + 0.04 * Math.cos(t * 15)
      );

      // Dynamic katakana roar SFX ('キィィィン!!' / 'バチバチッ!!') overlapping upper-left flame shoulder like ref_sheet_2.png!
      const sfxText = Math.floor(t * 1.5) % 2 === 0 ? 'キィィィン!!' : 'ゴゴゴッ!!';
      drawSlantedBadge(
        ctx,
        sfxText,
        width * 0.355,
        badgeY - 68 * uiScale,
        26 * uiScale,
        -0.14,
        '#fef08a',
        '#f97316',
        1 + 0.05 * Math.sin(t * 18)
      );

      drawComicAngerMark(ctx, anchors.angerAnchor.x, anchors.angerAnchor.y, 16 * uiScale, t);
    }
  }

  for (const co of ctrl.callouts) {
    const p = clamp(co.age / co.dur, 0, 1);
    const sc = p < 0.16 ? 0.5 + (p / 0.16) * 0.62 : p < 0.32 ? 1.12 - ((p - 0.16) / 0.16) * 0.12 : 1.0;
    const alpha = p > 0.74 ? 1 - (p - 0.74) / 0.26 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    drawSlantedBadge(
      ctx,
      co.text,
      Math.min(width * 0.74, tr.x - 62 * uiScale) + co.normX * 26 * uiScale,
      Math.min(height * 0.52, kbTopY - 92 * uiScale) - p * 12 * uiScale,
      (co.tier === 3 ? 22 : 18) * uiScale,
      co.tiltRad,
      '#fdf4ff',
      '#c084fc',
      sc
    );
    ctx.restore();
  }
}
