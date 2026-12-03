export const KEYBOARD_PROFILES = [
  'classic-mech',
  'low-chiclet',
  'retro-typewriter',
  'crystal-pudding',
  'split-ergo',
] as const;

export type KeyboardProfileId = (typeof KEYBOARD_PROFILES)[number];

export const KEYBOARD_VFX_IDS = [
  'none',
  'ripple-shockwave',
  'sparkle-burst',
  'combo-heatmap',
] as const;

export type KeyboardVfxId = (typeof KEYBOARD_VFX_IDS)[number];

export const MAX_RIPPLE_WAVES = 12;
export const MAX_VFX_PARTICLES = 128;
export const HEATMAP_HALF_LIFE_SEC = 1.8;

export function isKeyboardProfileId(raw: unknown): raw is KeyboardProfileId {
  return typeof raw === 'string' && (KEYBOARD_PROFILES as readonly string[]).includes(raw.trim());
}

export function normalizeKeyboardProfile(raw: unknown): KeyboardProfileId {
  return isKeyboardProfileId(raw) ? (raw.trim() as KeyboardProfileId) : 'classic-mech';
}

export function isKeyboardVfxId(raw: unknown): raw is KeyboardVfxId {
  return typeof raw === 'string' && (KEYBOARD_VFX_IDS as readonly string[]).includes(raw.trim());
}

export function normalizeKeyboardVfx(raw: unknown): KeyboardVfxId {
  return isKeyboardVfxId(raw) ? (raw.trim() as KeyboardVfxId) : 'none';
}

export interface KeyboardProfileVisualSpec {
  id: KeyboardProfileId;
  chassisColor: string;
  bezelColor: string;
  plateColor: string;
  capHeightScale: number;
  boardHeightScale: number;
  roundKeycaps: boolean;
  chromeRing: boolean;
  puddingSkirtGlow: boolean;
  splitTentRad: number;
}

export function getKeyboardProfileSpec(profile: KeyboardProfileId): KeyboardProfileVisualSpec {
  switch (profile) {
    case 'low-chiclet':
      return {
        id: 'low-chiclet',
        chassisColor: '#d4d8de',
        bezelColor: '#e2e6ec',
        plateColor: '#1f242d',
        capHeightScale: 0.34,
        boardHeightScale: 0.42,
        roundKeycaps: false,
        chromeRing: false,
        puddingSkirtGlow: false,
        splitTentRad: 0,
      };
    case 'retro-typewriter':
      return {
        id: 'retro-typewriter',
        chassisColor: '#2c221e',
        bezelColor: '#9ca3af',
        plateColor: '#1c1917',
        capHeightScale: 1.16,
        boardHeightScale: 1.22,
        roundKeycaps: true,
        chromeRing: true,
        puddingSkirtGlow: false,
        splitTentRad: 0,
      };
    case 'crystal-pudding':
      return {
        id: 'crystal-pudding',
        chassisColor: '#1e1b4b',
        bezelColor: '#312e81',
        plateColor: '#38bdf8',
        capHeightScale: 1.04,
        boardHeightScale: 0.96,
        roundKeycaps: false,
        chromeRing: false,
        puddingSkirtGlow: true,
        splitTentRad: 0,
      };
    case 'split-ergo':
      return {
        id: 'split-ergo',
        chassisColor: '#18181b',
        bezelColor: '#27272a',
        plateColor: '#0f172a',
        capHeightScale: 0.86,
        boardHeightScale: 0.78,
        roundKeycaps: false,
        chromeRing: false,
        puddingSkirtGlow: false,
        splitTentRad: 0.11,
      };
    case 'classic-mech':
    default:
      return {
        id: 'classic-mech',
        chassisColor: '#202229',
        bezelColor: '#2c2f38',
        plateColor: '#181a20',
        capHeightScale: 1.0,
        boardHeightScale: 1.0,
        roundKeycaps: false,
        chromeRing: false,
        puddingSkirtGlow: false,
        splitTentRad: 0,
      };
  }
}

export interface RippleWave {
  active: boolean;
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
}

export interface SparkleParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  hue: number;
}

export function sampleHeatmapColorHex(heat: number): string {
  const h = Math.max(0, Math.min(1, heat));
  if (h < 0.25) return '#38bdf8'; // Stage 1: cool cyan
  if (h < 0.55) return '#a3e635'; // Stage 2: neon lime
  if (h < 0.80) return '#fb923c'; // Stage 3: warm amber
  return '#f43f5e'; // Stage 4: blazing crimson
}

/**
 * Deterministic bounded VFX engine shared across unit tests, 2D Canvas, and 3D Three.js:
 * - Ripple ring buffer strictly capped at `MAX_RIPPLE_WAVES = 12`
 * - Sparkle object pool strictly capped at `MAX_VFX_PARTICLES = 128`
 * - Per-key thermal map decayed via exact exponential half-life `exp(-dt / halfLife)`
 */
export class KeyboardVfxEngine {
  public readonly ripples: RippleWave[];
  public readonly particles: SparkleParticle[];
  private rippleCursor = 0;
  private particleCursor = 0;
  private rngSeed = 0x9e3779b9;
  private readonly keyHeat = new Map<string, number>();

  constructor() {
    this.ripples = Array.from({ length: MAX_RIPPLE_WAVES }, () => ({
      active: false,
      x: 0,
      y: 0,
      age: 0,
      duration: 0.55,
      maxRadius: 0.55,
    }));
    this.particles = Array.from({ length: MAX_VFX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      age: 0,
      life: 0.45,
      size: 1,
      hue: 0,
    }));
  }

  private nextRand(): number {
    this.rngSeed = (this.rngSeed * 1664525 + 1013904223) >>> 0;
    return this.rngSeed / 0x100000000;
  }

  public clear(): void {
    for (const r of this.ripples) r.active = false;
    for (const p of this.particles) p.active = false;
    this.keyHeat.clear();
  }

  public triggerKeyPress(
    vfx: KeyboardVfxId,
    keyId: string,
    x: number,
    y: number,
    radiusScale = 0.55,
    burstCount = 8,
  ): void {
    if (vfx === 'none') return;

    if (vfx === 'ripple-shockwave') {
      const slot = this.ripples[this.rippleCursor % MAX_RIPPLE_WAVES];
      this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLE_WAVES;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.age = 0;
      slot.duration = 0.52;
      slot.maxRadius = radiusScale;
    } else if (vfx === 'sparkle-burst') {
      const n = Math.max(1, Math.min(24, burstCount));
      for (let i = 0; i < n; i++) {
        const p = this.particles[this.particleCursor % MAX_VFX_PARTICLES];
        this.particleCursor = (this.particleCursor + 1) % MAX_VFX_PARTICLES;
        const ang = this.nextRand() * Math.PI * 2;
        const spd = (0.35 + this.nextRand() * 0.85) * radiusScale;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.age = 0;
        p.life = 0.36 + this.nextRand() * 0.24;
        p.size = 0.75 + this.nextRand() * 0.65;
        p.hue = this.nextRand();
      }
    } else if (vfx === 'combo-heatmap') {
      const prev = this.keyHeat.get(keyId) ?? 0;
      if (this.keyHeat.size >= 256 && !this.keyHeat.has(keyId)) {
        const first = this.keyHeat.keys().next().value;
        if (first) this.keyHeat.delete(first);
      }
      this.keyHeat.set(keyId, Math.min(1.0, prev + 0.34));
    }
  }

  public step(dtRaw: number, halfLifeSec = HEATMAP_HALF_LIFE_SEC): void {
    const dt = Math.max(0, Math.min(0.25, Number.isFinite(dtRaw) ? dtRaw : 0.016));
    if (dt <= 0) return;

    for (let i = 0; i < MAX_RIPPLE_WAVES; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.duration) {
        r.active = false;
      }
    }

    for (let i = 0; i < MAX_VFX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    if (this.keyHeat.size > 0) {
      const decay = Math.exp(-dt / Math.max(0.05, halfLifeSec));
      for (const [k, v] of this.keyHeat.entries()) {
        const next = v * decay;
        if (next < 0.008) {
          this.keyHeat.delete(k);
        } else {
          this.keyHeat.set(k, next);
        }
      }
    }
  }

  public getActiveRippleCount(): number {
    let n = 0;
    for (let i = 0; i < MAX_RIPPLE_WAVES; i++) {
      if (this.ripples[i].active) n++;
    }
    return n;
  }

  public getActiveParticleCount(): number {
    let n = 0;
    for (let i = 0; i < MAX_VFX_PARTICLES; i++) {
      if (this.particles[i].active) n++;
    }
    return n;
  }

  public getKeyHeat(keyId: string): number {
    return this.keyHeat.get(keyId) ?? 0;
  }

  public hasAnyActiveEffect(): boolean {
    return (
      this.keyHeat.size > 0 ||
      this.getActiveRippleCount() > 0 ||
      this.getActiveParticleCount() > 0
    );
  }
}

export function drawKeyboardVfx2D(
  ctx: CanvasRenderingContext2D,
  engine: KeyboardVfxEngine,
  accentHex: string,
): void {
  ctx.save();
  for (let i = 0; i < MAX_RIPPLE_WAVES; i++) {
    const r = engine.ripples[i];
    if (!r.active) continue;
    const u = Math.min(1, r.age / Math.max(0.05, r.duration));
    const rad = r.maxRadius * (0.2 + 0.8 * u);
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = (1 - u) * 0.75;
    ctx.lineWidth = Math.max(1.2, 3.2 * (1 - u));
    ctx.beginPath();
    ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < MAX_VFX_PARTICLES; i++) {
    const p = engine.particles[i];
    if (!p.active) continue;
    const u = Math.min(1, p.age / Math.max(0.05, p.life));
    ctx.globalAlpha = (1 - u) * 0.9;
    ctx.fillStyle = p.hue > 0.5 ? '#fde047' : accentHex;
    const sz = Math.max(1.2, 3.6 * p.size * (1 - u * 0.7));
    ctx.beginPath();
    ctx.arc(p.x, p.y - Math.sin(u * Math.PI) * 8, sz, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
