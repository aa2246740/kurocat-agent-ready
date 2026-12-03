import { isCastSkin } from '../handoverLite/cast.ts';
import { resolveCustomSkin, type CatSkinConfig } from '../catSkins.ts';
import {
  drawArchetypeOverlay2D,
  getArchetypeAnatomy,
  normalizeSpeciesArchetype,
} from './characterArchetypes.ts';
import { SpritePackRenderer2D } from './spritePackRenderer.ts';
import {
  ACCESSORY_SLOTS,
  drawAccessory2D,
  isCharacterBoundSlot,
  type AccessoryDef,
  type EquippedAccessoriesMap,
} from './accessories.ts';
import type { ActionParticleKind, ActionSoundKind } from './actionTimeline.ts';

export const DUO_INTERACTION_MODES = [
  'confrontation',
  'high-five',
  'sync-dance',
  'whisper',
  'buddy',
] as const;

export type DuoInteractionMode = (typeof DUO_INTERACTION_MODES)[number];

export type DuoPhase = 'idle' | 'approach' | 'climax' | 'settle' | 'buddy';

export interface DuoPoseFrame {
  active: boolean;
  mode: DuoInteractionMode | null;
  phase: DuoPhase;
  progress: number;
  /** Width-normalized horizontal offset (`w_unit`, 1.0 = standard pet shoulder width). */
  residentXW: number;
  partnerXW: number;
  residentJumpW: number;
  partnerJumpW: number;
  residentLeanRad: number;
  partnerLeanRad: number;
  residentEarFlatten: number;
  partnerEarFlatten: number;
  residentPawRaise: number;
  partnerPawRaise: number;
  residentAlpha: number;
  partnerAlpha: number;
  firedParticle: ActionParticleKind | null;
  firedSound: ActionSoundKind | null;
  completedSwapToSkin: CatSkinConfig | null;
}

export function isDuoInteractionMode(raw: unknown): raw is DuoInteractionMode {
  return (
    typeof raw === 'string' &&
    (DUO_INTERACTION_MODES as readonly string[]).includes(raw.trim().toLowerCase())
  );
}

export function normalizeDuoMode(raw: unknown): DuoInteractionMode {
  if (typeof raw !== 'string') return 'confrontation';
  const clean = raw.trim().toLowerCase();
  return (DUO_INTERACTION_MODES as readonly string[]).includes(clean)
    ? (clean as DuoInteractionMode)
    : 'confrontation';
}

export function shouldUseLegacyCastHandover(opts: {
  is3D: boolean;
  matchesCastView: boolean;
  prevSkin: CatSkinConfig | null | undefined;
  nextSkin: CatSkinConfig | null | undefined;
}): boolean {
  const { is3D, matchesCastView, prevSkin, nextSkin } = opts;
  if (!is3D || !matchesCastView) return false;
  if (!isCastSkin(prevSkin) || !isCastSkin(nextSkin)) return false;
  if (prevSkin.id === nextSkin.id) return false;
  const spA = normalizeSpeciesArchetype(prevSkin.speciesArchetype);
  const spB = normalizeSpeciesArchetype(nextSkin.speciesArchetype);
  if (spA !== 'cat' || spB !== 'cat') return false;
  if (prevSkin.spritePack || nextSkin.spritePack) return false;
  return true;
}

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export class DuoInteractionController {
  private mode: DuoInteractionMode | null = null;
  private partnerSkin: CatSkinConfig | null = null;
  private swapOnComplete = false;
  private durationSec = 3.2;
  private elapsedSec = 0;
  private climaxFired = false;
  private buddySkins: CatSkinConfig | null = null;
  private buddyClock = 0;

  public getPartnerSkin(): CatSkinConfig | null {
    return this.mode === 'buddy' || this.mode === null ? (this.mode ? this.partnerSkin : this.buddySkins) : this.partnerSkin;
  }

  public isTransientActive(): boolean {
    return this.mode !== null && this.mode !== 'buddy';
  }

  public isActive(): boolean {
    return this.mode !== null || this.buddySkins !== null;
  }

  public setCompanionBuddy(skin: CatSkinConfig | null): void {
    this.buddySkins = skin;
    if (!skin && this.mode === 'buddy') {
      this.mode = null;
      this.partnerSkin = null;
    }
  }

  public startInteraction(opts: {
    mode: DuoInteractionMode;
    partnerSkin: CatSkinConfig;
    swapOnComplete?: boolean;
    durationMs?: number;
  }): void {
    if (opts.mode === 'buddy') {
      this.buddySkins = opts.partnerSkin;
      this.mode = null;
      this.partnerSkin = null;
      return;
    }
    this.mode = opts.mode;
    this.partnerSkin = opts.partnerSkin;
    this.swapOnComplete = Boolean(opts.swapOnComplete);
    const defaultMs =
      opts.mode === 'confrontation' ? 3200 : opts.mode === 'sync-dance' ? 3000 : 2400;
    const ms =
      typeof opts.durationMs === 'number' && Number.isFinite(opts.durationMs)
        ? Math.max(800, Math.min(12_000, opts.durationMs))
        : defaultMs;
    this.durationSec = ms / 1000;
    this.elapsedSec = 0;
    this.climaxFired = false;
  }

  public cancel(): void {
    this.mode = null;
    this.partnerSkin = null;
    this.swapOnComplete = false;
    this.elapsedSec = 0;
    this.climaxFired = false;
  }

  public step(dtRaw: number, residentTypingEnergy = 0): DuoPoseFrame {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtRaw) ? dtRaw : 0.016));
    this.buddyClock += dt;

    if (this.mode && this.mode !== 'buddy' && this.partnerSkin) {
      const activeMode = this.mode;
      const partner = this.partnerSkin;
      this.elapsedSec += dt;
      const p = Math.max(0, Math.min(1, this.elapsedSec / Math.max(0.2, this.durationSec)));

      let phase: DuoPhase = p < 0.34 ? 'approach' : p < 0.68 ? 'climax' : 'settle';
      let firedParticle: ActionParticleKind | null = null;
      let firedSound: ActionSoundKind | null = null;
      if (phase === 'climax' && !this.climaxFired) {
        this.climaxFired = true;
        if (activeMode === 'confrontation') {
          firedParticle = 'anger-vein';
          firedSound = 'yowl';
        } else if (activeMode === 'high-five') {
          firedParticle = 'sparkle';
          firedSound = 'chirp';
        } else if (activeMode === 'sync-dance') {
          firedParticle = 'music-note';
          firedSound = 'chirp';
        } else if (activeMode === 'whisper') {
          firedParticle = 'heart';
          firedSound = 'purr';
        }
      }

      let residentXW = 0;
      let partnerXW = 1.6;
      let residentJumpW = 0;
      let partnerJumpW = 0;
      let residentLeanRad = 0;
      let partnerLeanRad = 0;
      let residentEarFlatten = 0;
      let partnerEarFlatten = 0;
      let residentPawRaise = 0;
      let partnerPawRaise = 0;
      let residentAlpha = 1;
      let partnerAlpha = 1;

      if (activeMode === 'confrontation') {
        if (p < 0.34) {
          const u = smooth(p / 0.34);
          residentXW = -0.26 * u;
          partnerXW = 2.25 + (0.64 - 2.25) * u;
          partnerJumpW = Math.abs(Math.sin(u * Math.PI * 3)) * 0.14;
          partnerAlpha = Math.min(1, u * 1.6);
        } else if (p < 0.68) {
          const u = (p - 0.34) / 0.34;
          const arch = Math.sin(u * Math.PI);
          residentXW = -0.26 - 0.04 * arch;
          partnerXW = 0.64 - 0.06 * arch;
          residentJumpW = 0.08 * arch;
          partnerJumpW = 0.10 * arch;
          residentLeanRad = -0.14 * arch;
          partnerLeanRad = 0.16 * arch;
          residentEarFlatten = 0.85 * arch;
          partnerEarFlatten = 0.85 * arch;
        } else {
          const u = smooth((p - 0.68) / 0.32);
          if (this.swapOnComplete) {
            residentXW = -0.26 + (-2.35 - -0.26) * u;
            partnerXW = 0.64 * (1 - u);
            residentJumpW = Math.abs(Math.sin(u * Math.PI * 2)) * 0.12;
            partnerJumpW = Math.sin(u * Math.PI) * 0.16;
            residentAlpha = Math.max(0, 1 - u * 1.25);
          } else {
            residentXW = -0.26 * (1 - u);
            partnerXW = 0.64 + (2.25 - 0.64) * u;
            partnerAlpha = Math.max(0, 1 - u * 1.25);
          }
        }
      } else if (activeMode === 'high-five') {
        if (p < 0.34) {
          const u = smooth(p / 0.34);
          residentXW = -0.44 * u;
          partnerXW = 2.0 + (0.46 - 2.0) * u;
          partnerAlpha = Math.min(1, u * 1.8);
        } else if (p < 0.68) {
          const u = (p - 0.34) / 0.34;
          const arc = Math.sin(u * Math.PI);
          residentXW = -0.44 + 0.12 * arc;
          partnerXW = 0.46 - 0.12 * arc;
          residentJumpW = 0.38 * arc;
          partnerJumpW = 0.38 * arc;
          residentPawRaise = arc;
          partnerPawRaise = arc;
          residentLeanRad = 0.12 * arc;
          partnerLeanRad = -0.12 * arc;
        } else {
          const u = smooth((p - 0.68) / 0.32);
          residentXW = -0.44 * (1 - u);
          partnerXW = 0.46 + (2.05 - 0.46) * u;
          partnerAlpha = Math.max(0, 1 - u * 1.2);
        }
      } else if (activeMode === 'sync-dance') {
        const enter = p < 0.2 ? smooth(p / 0.2) : p > 0.82 ? smooth((1 - p) / 0.18) : 1;
        const beat = Math.sin(this.elapsedSec * Math.PI * 3.2);
        const hop = Math.abs(Math.cos(this.elapsedSec * Math.PI * 3.2));
        residentXW = -0.48 * enter + beat * 0.10 * enter;
        partnerXW = 2.0 * (1 - enter) + (0.58 + beat * 0.10) * enter;
        residentJumpW = hop * 0.18 * enter;
        partnerJumpW = hop * 0.18 * enter;
        residentLeanRad = beat * 0.18 * enter;
        partnerLeanRad = beat * 0.18 * enter;
        partnerAlpha = enter;
      } else if (activeMode === 'whisper') {
        if (p < 0.34) {
          const u = smooth(p / 0.34);
          residentXW = -0.22 * u;
          partnerXW = 1.95 + (0.44 - 1.95) * u;
          partnerAlpha = Math.min(1, u * 1.8);
        } else if (p < 0.72) {
          const u = (p - 0.34) / 0.38;
          const nod = Math.sin(u * Math.PI * 3) * 0.04;
          residentXW = -0.22;
          partnerXW = 0.44;
          residentLeanRad = 0.10;
          partnerLeanRad = -0.22 + nod;
        } else {
          const u = smooth((p - 0.72) / 0.28);
          residentXW = -0.22 * (1 - u);
          partnerXW = 0.44 + (1.95 - 0.44) * u;
          partnerAlpha = Math.max(0, 1 - u * 1.25);
        }
      }

      if (this.elapsedSec >= this.durationSec) {
        const completedSwap = this.swapOnComplete ? partner : null;
        this.cancel();
        return {
          active: this.buddySkins !== null,
          mode: this.buddySkins ? 'buddy' : null,
          phase: this.buddySkins ? 'buddy' : 'idle',
          progress: 1,
          residentXW: 0,
          partnerXW: this.buddySkins ? 1.08 : 0,
          residentJumpW: 0,
          partnerJumpW: 0,
          residentLeanRad: 0,
          partnerLeanRad: 0,
          residentEarFlatten: 0,
          partnerEarFlatten: 0,
          residentPawRaise: 0,
          partnerPawRaise: 0,
          residentAlpha: 1,
          partnerAlpha: this.buddySkins ? 1 : 0,
          firedParticle,
          firedSound,
          completedSwapToSkin: completedSwap,
        };
      }

      return {
        active: true,
        mode: activeMode,
        phase,
        progress: p,
        residentXW,
        partnerXW,
        residentJumpW,
        partnerJumpW,
        residentLeanRad,
        partnerLeanRad,
        residentEarFlatten,
        partnerEarFlatten,
        residentPawRaise,
        partnerPawRaise,
        residentAlpha,
        partnerAlpha,
        firedParticle,
        firedSound,
        completedSwapToSkin: null,
      };
    }

    if (this.buddySkins) {
      const bob = Math.sin(this.buddyClock * 2.4) * 0.02 + residentTypingEnergy * 0.04;
      const sway = Math.sin(this.buddyClock * 1.6) * 0.04;
      return {
        active: true,
        mode: 'buddy',
        phase: 'buddy',
        progress: 0,
        residentXW: 0,
        partnerXW: 1.08,
        residentJumpW: 0,
        partnerJumpW: bob,
        residentLeanRad: 0,
        partnerLeanRad: sway,
        residentEarFlatten: 0,
        partnerEarFlatten: 0,
        residentPawRaise: 0,
        partnerPawRaise: Math.min(1, residentTypingEnergy),
        residentAlpha: 1,
        partnerAlpha: 1,
        firedParticle: null,
        firedSound: null,
        completedSwapToSkin: null,
      };
    }

    return {
      active: false,
      mode: null,
      phase: 'idle',
      progress: 0,
      residentXW: 0,
      partnerXW: 0,
      residentJumpW: 0,
      partnerJumpW: 0,
      residentLeanRad: 0,
      partnerLeanRad: 0,
      residentEarFlatten: 0,
      partnerEarFlatten: 0,
      residentPawRaise: 0,
      partnerPawRaise: 0,
      residentAlpha: 1,
      partnerAlpha: 0,
      firedParticle: null,
      firedSound: null,
      completedSwapToSkin: null,
    };
  }
}

export function drawPartnerAvatar2D(
  ctx: CanvasRenderingContext2D,
  sprite2d: SpritePackRenderer2D,
  skin: CatSkinConfig,
  frame: DuoPoseFrame,
  baseCenterX: number,
  baseBottomY: number,
  wUnitPx: number,
  elapsedSec: number,
  equipped?: EquippedAccessoriesMap | null,
  catalog?: ReadonlyMap<string, AccessoryDef>,
): void {
  if (!frame.active || frame.partnerAlpha <= 0.02) return;
  const cx = baseCenterX + frame.partnerXW * wUnitPx;
  const by = baseBottomY - frame.partnerJumpW * wUnitPx;
  const resolved = resolveCustomSkin(skin);
  const species = normalizeSpeciesArchetype(skin.speciesArchetype);
  const spec = getArchetypeAnatomy(species);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, frame.partnerAlpha));
  ctx.translate(cx, by);
  ctx.rotate(frame.partnerLeanRad);

  let drewSprite = false;
  if (skin.spritePack) {
    drewSprite = sprite2d.draw(
      ctx,
      skin.spritePack,
      {
        leftDown: frame.partnerPawRaise > 0.35,
        rightDown: frame.partnerPawRaise > 0.65,
        blinking: Math.sin(elapsedSec * 2.1) > 0.97,
        happy: frame.mode === 'high-five' || frame.mode === 'sync-dance',
        sleeping: false,
      },
      elapsedSec,
      0,
      0,
      wUnitPx * 1.45,
    );
  }

  const headR = wUnitPx * 0.36;
  const headY = -wUnitPx * 0.88;

  if (!drewSprite) {
    // Pear-shaped chubby frog/pet body + creamy belly bib
    const bodyRx = species === 'frog' ? wUnitPx * 0.46 : wUnitPx * 0.40;
    const bodyRy = species === 'frog' ? wUnitPx * 0.46 : wUnitPx * 0.44;
    ctx.fillStyle = resolved.furColor;
    ctx.beginPath();
    ctx.ellipse(0, -wUnitPx * 0.42, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.fill();
    if (resolved.outlineColor) {
      ctx.strokeStyle = resolved.outlineColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    if (resolved.bellyBibColor) {
      ctx.fillStyle = resolved.bellyBibColor;
      ctx.beginPath();
      ctx.ellipse(0, -wUnitPx * 0.37, bodyRx * 0.72, bodyRy * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (spec.earStyle === 'ears') {
      ctx.fillStyle = resolved.earOuterColor;
      for (const s of [-1, 1] as const) {
        ctx.save();
        ctx.translate(s * headR * 0.58, headY - headR * 0.62);
        ctx.rotate(s * (0.18 + frame.partnerEarFlatten * 0.55));
        ctx.beginPath();
        ctx.ellipse(0, -headR * 0.28 * spec.earLengthMul, headR * 0.24, headR * 0.36 * spec.earLengthMul, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.fillStyle = resolved.furColor;
    ctx.beginPath();
    ctx.ellipse(0, headY, headR * spec.headWidth, headR * (species === 'frog' ? 0.78 : 0.92), 0, 0, Math.PI * 2);
    ctx.fill();
    if (resolved.outlineColor) {
      ctx.strokeStyle = resolved.outlineColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    drawArchetypeOverlay2D(ctx, species, { x: 0, y: headY }, headR, {
      fur: resolved.furColor,
      secondary: resolved.furSecondaryColor,
      accent: resolved.accentColor,
      eyeTop: resolved.eyeColorTop,
      pupil: resolved.pupilColor,
      outline: resolved.outlineColor || '#524840',
      mouth: resolved.mouthColor || '#524840',
      eyeSquint: frame.mode === 'confrontation' ? 0.52 : 0,
      laughOpen: frame.mode === 'high-five' || frame.mode === 'sync-dance' ? 0.62 : 0,
      cheekPuff: frame.partnerPawRaise * 0.6,
    });

    if (species !== 'frog') {
      ctx.fillStyle = resolved.eyeColorTop;
      for (const s of [-1, 1] as const) {
        ctx.beginPath();
        ctx.arc(s * headR * 0.38, headY + spec.eyeOffsetY * headR * 0.35, headR * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = resolved.pawColor;
    const pawLift = frame.partnerPawRaise * wUnitPx * 0.34;
    ctx.beginPath();
    ctx.arc(-wUnitPx * 0.22, -wUnitPx * 0.16 - pawLift, wUnitPx * 0.11, 0, Math.PI * 2);
    ctx.arc(wUnitPx * 0.22, -wUnitPx * 0.16 - pawLift * 0.5, wUnitPx * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }

  if (equipped && catalog) {
    for (const slot of ACCESSORY_SLOTS) {
      if (!isCharacterBoundSlot(slot)) continue;
      const id = equipped[slot];
      const def = id ? catalog.get(id) : undefined;
      if (!def) continue;
      const ay =
        slot === 'head_top'
          ? headY - headR * (species === 'frog' ? 0.98 : 0.85)
          : slot === 'eyes'
            ? headY - (species === 'frog' ? headR * 0.66 : 0)
            : -wUnitPx * 0.56;
      drawAccessory2D(ctx, def, 0, ay, headR * 1.6, elapsedSec);
    }
  }

  ctx.restore();
}
