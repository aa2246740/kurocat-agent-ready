import { ACCESSORY_SLOTS, type AccessorySlotId } from './accessories.ts';

export interface SpritePackConfig {
  idle: string;
  leftPaw?: string;
  rightPaw?: string;
  bothPaws?: string;
  blink?: string;
  happy?: string;
  sleep?: string;
  anchor?: [number, number];
  slots?: Partial<Record<AccessorySlotId, [number, number]>>;
}

export type SpriteFrameKey =
  | 'idle'
  | 'leftPaw'
  | 'rightPaw'
  | 'bothPaws'
  | 'blink'
  | 'happy'
  | 'sleep';

export interface SpriteFrameInputState {
  leftDown: boolean;
  rightDown: boolean;
  blinking: boolean;
  happy: boolean;
  sleeping: boolean;
}

function isSafeSpriteUri(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s || s.length > 262_144) return false;
  if (/^data:image\/(png|webp|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) {
    return true;
  }
  if (/^(javascript|vbscript|http|https|ftp|file):/i.test(s)) {
    return false;
  }
  if (s.includes('..') || s.includes('\\') || /[\x00-\x1f]/.test(s)) {
    return false;
  }
  return /\.(png|webp|jpg|jpeg|gif|svg)$/i.test(s) || s.startsWith('assets/') || s.startsWith('/assets/');
}

export function validateSpritePack(
  raw: unknown,
): { ok: true; value: SpritePackConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'spritePack must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!isSafeSpriteUri(obj.idle)) {
    return {
      ok: false,
      error: 'spritePack.idle must be a valid data:image/... URI or local asset path.',
    };
  }
  const out: SpritePackConfig = { idle: obj.idle.trim() };
  for (const key of ['leftPaw', 'rightPaw', 'bothPaws', 'blink', 'happy', 'sleep'] as const) {
    const v = obj[key];
    if (v !== undefined && v !== null && v !== '') {
      if (!isSafeSpriteUri(v)) {
        return { ok: false, error: `spritePack.${key} has an unsafe or invalid URI.` };
      }
      out[key] = v.trim();
    }
  }
  if (obj.anchor !== undefined) {
    if (
      !Array.isArray(obj.anchor) ||
      obj.anchor.length !== 2 ||
      typeof obj.anchor[0] !== 'number' ||
      typeof obj.anchor[1] !== 'number' ||
      !Number.isFinite(obj.anchor[0]) ||
      !Number.isFinite(obj.anchor[1]) ||
      obj.anchor[0] < 0 ||
      obj.anchor[0] > 1 ||
      obj.anchor[1] < 0 ||
      obj.anchor[1] > 1
    ) {
      return { ok: false, error: 'spritePack.anchor must be [x, y] within 0.0..=1.0.' };
    }
    out.anchor = [obj.anchor[0], obj.anchor[1]];
  }
  if (obj.slots !== undefined) {
    if (!obj.slots || typeof obj.slots !== 'object' || Array.isArray(obj.slots)) {
      return { ok: false, error: 'spritePack.slots must be a slot-to-[x,y] map.' };
    }
    const slotsOut: Partial<Record<AccessorySlotId, [number, number]>> = {};
    for (const [slotKey, coords] of Object.entries(obj.slots as Record<string, unknown>)) {
      if (!(ACCESSORY_SLOTS as readonly string[]).includes(slotKey)) {
        return { ok: false, error: `Invalid spritePack slot '${slotKey}'.` };
      }
      if (
        !Array.isArray(coords) ||
        coords.length !== 2 ||
        typeof coords[0] !== 'number' ||
        typeof coords[1] !== 'number' ||
        !Number.isFinite(coords[0]) ||
        !Number.isFinite(coords[1])
      ) {
        return { ok: false, error: `spritePack.slots.${slotKey} must be [x, y] finite numbers.` };
      }
      slotsOut[slotKey as AccessorySlotId] = [coords[0], coords[1]];
    }
    out.slots = slotsOut;
  }
  return { ok: true, value: out };
}

export function selectSpriteFrame(
  pack: SpritePackConfig,
  state: SpriteFrameInputState,
): { key: SpriteFrameKey; src: string } {
  if (state.sleeping && pack.sleep) return { key: 'sleep', src: pack.sleep };
  if (state.happy && pack.happy) return { key: 'happy', src: pack.happy };
  if (state.leftDown && state.rightDown && pack.bothPaws) {
    return { key: 'bothPaws', src: pack.bothPaws };
  }
  if (state.leftDown && pack.leftPaw) return { key: 'leftPaw', src: pack.leftPaw };
  if (state.rightDown && pack.rightPaw) return { key: 'rightPaw', src: pack.rightPaw };
  if (state.blinking && pack.blink) return { key: 'blink', src: pack.blink };
  return { key: 'idle', src: pack.idle };
}

export function computeSpriteBreathDeform(
  elapsedSec: number,
  pawEnergy: number,
  sleeping: boolean,
): { scaleX: number; scaleY: number; offsetY: number; tiltRad: number } {
  const rate = sleeping ? 1.4 : 2.3;
  const wave = Math.sin(elapsedSec * rate);
  const pressSquash = Math.max(0, Math.min(1, pawEnergy)) * 0.055;
  const scaleY = 1.0 + wave * (sleeping ? 0.026 : 0.018) - pressSquash;
  const scaleX = 1.0 - wave * 0.010 + pressSquash * 0.65;
  const offsetY = (1 - scaleY) * 0.18;
  const tiltRad = Math.sin(elapsedSec * 1.15) * (sleeping ? 0.008 : 0.016);
  return { scaleX, scaleY, offsetY, tiltRad };
}

export class SpritePackRenderer2D {
  private readonly imgCache = new Map<string, HTMLImageElement>();

  private getOrLoad(src: string): HTMLImageElement | null {
    if (typeof Image === 'undefined') return null;
    let img = this.imgCache.get(src);
    if (!img) {
      if (this.imgCache.size >= 32) {
        const oldest = this.imgCache.keys().next().value;
        if (oldest) this.imgCache.delete(oldest);
      }
      img = new Image();
      img.decoding = 'async';
      img.src = src;
      this.imgCache.set(src, img);
    }
    return img;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    pack: SpritePackConfig,
    state: SpriteFrameInputState,
    elapsedSec: number,
    centerX: number,
    baseY: number,
    targetHeight = 190,
  ): boolean {
    const { src } = selectSpriteFrame(pack, state);
    const img = this.getOrLoad(src) ?? this.getOrLoad(pack.idle);
    if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return false;
    }
    const aspect = img.naturalWidth / img.naturalHeight;
    const h = targetHeight;
    const w = h * aspect;
    const anchorX = pack.anchor ? pack.anchor[0] : 0.5;
    const anchorY = pack.anchor ? pack.anchor[1] : 0.92;
    const pawEnergy = (state.leftDown ? 0.5 : 0) + (state.rightDown ? 0.5 : 0);
    const deform = computeSpriteBreathDeform(elapsedSec, pawEnergy, state.sleeping);

    ctx.save();
    ctx.translate(centerX, baseY);
    ctx.rotate(deform.tiltRad);
    ctx.scale(deform.scaleX, deform.scaleY);
    ctx.drawImage(img, -w * anchorX, -h * anchorY, w, h);
    ctx.restore();
    return true;
  }

  public dispose(): void {
    this.imgCache.clear();
  }
}
