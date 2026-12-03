export const SPECIES_ARCHETYPES = [
  'cat',
  'bunny',
  'bear',
  'shiba',
  'frog',
  'penguin',
  'robot',
] as const;

export type SpeciesArchetype = (typeof SPECIES_ARCHETYPES)[number];

export type EarSpringCenter = 'head' | 'world';

export interface EarSpringConfig {
  stiffness: number;
  dragForce: number;
  gravityPower: number;
  center: EarSpringCenter;
}

export interface ArchetypeAnatomySpec {
  species: SpeciesArchetype;
  faceShape: 'round' | 'square' | 'wide' | 'fox' | 'oval';
  headWidth: number;
  jawSquareness: number;
  earShape: 'cat' | 'round' | 'tall' | 'small' | 'wide' | 'folded' | 'floppy';
  earScale: number;
  earSpacing: number;
  earTilt: number;
  earLengthMul: number;
  earStyle: 'ears' | 'eye-domes' | 'none' | 'antenna';
  tailStyle: 'long' | 'pom' | 'stub' | 'curled' | 'none' | 'wedge' | 'plug';
  eyeOffsetY: number;
  eyeSpacing: number;
  eyeScale: number;
  noseShape: 'cat' | 'round' | 'wide' | 'small' | 'none';
  mouthShape: 'w' | 'smile' | 'flat' | 'open' | 'blep' | 'none';
  mouthScale: number;
  whiskerLength: number;
  eyebrowStyle: 'none' | 'soft' | 'thick' | 'angry' | 'worried';
  bodyChubbiness: number;
  hasMuzzle: boolean;
  hasBeak: boolean;
  flipperArms: boolean;
  hasVisor: boolean;
  defaultEarSpring: EarSpringConfig;
}

const ARCHETYPE_SPECS: Record<SpeciesArchetype, ArchetypeAnatomySpec> = {
  cat: {
    species: 'cat',
    faceShape: 'round',
    headWidth: 1.0,
    jawSquareness: 0.0,
    earShape: 'cat',
    earScale: 1.0,
    earSpacing: 1.0,
    earTilt: 0.0,
    earLengthMul: 1.0,
    earStyle: 'ears',
    tailStyle: 'long',
    eyeOffsetY: 0.0,
    eyeSpacing: 1.0,
    eyeScale: 1.0,
    noseShape: 'cat',
    mouthShape: 'w',
    mouthScale: 1.0,
    whiskerLength: 1.0,
    eyebrowStyle: 'none',
    bodyChubbiness: 1.0,
    hasMuzzle: false,
    hasBeak: false,
    flipperArms: false,
    hasVisor: false,
    defaultEarSpring: { stiffness: 1.8, dragForce: 0.45, gravityPower: 0.15, center: 'head' },
  },
  bunny: {
    species: 'bunny',
    faceShape: 'oval',
    headWidth: 0.96,
    jawSquareness: 0.08,
    earShape: 'tall',
    earScale: 1.48,
    earSpacing: 0.78,
    earTilt: -0.16,
    earLengthMul: 2.1,
    earStyle: 'ears',
    tailStyle: 'pom',
    eyeOffsetY: 0.12,
    eyeSpacing: 1.06,
    eyeScale: 1.12,
    noseShape: 'small',
    mouthShape: 'w',
    mouthScale: 0.88,
    whiskerLength: 0.65,
    eyebrowStyle: 'none',
    bodyChubbiness: 1.08,
    hasMuzzle: false,
    hasBeak: false,
    flipperArms: false,
    hasVisor: false,
    defaultEarSpring: { stiffness: 1.35, dragForce: 0.36, gravityPower: 0.28, center: 'head' },
  },
  bear: {
    species: 'bear',
    faceShape: 'wide',
    headWidth: 1.16,
    jawSquareness: 0.38,
    earShape: 'round',
    earScale: 0.86,
    earSpacing: 1.18,
    earTilt: 0.12,
    earLengthMul: 0.82,
    earStyle: 'ears',
    tailStyle: 'stub',
    eyeOffsetY: -0.06,
    eyeSpacing: 0.92,
    eyeScale: 0.86,
    noseShape: 'round',
    mouthShape: 'w',
    mouthScale: 1.05,
    whiskerLength: 0.0,
    eyebrowStyle: 'soft',
    bodyChubbiness: 1.18,
    hasMuzzle: true,
    hasBeak: false,
    flipperArms: false,
    hasVisor: false,
    defaultEarSpring: { stiffness: 2.6, dragForce: 0.62, gravityPower: 0.10, center: 'head' },
  },
  shiba: {
    species: 'shiba',
    faceShape: 'fox',
    headWidth: 1.04,
    jawSquareness: 0.24,
    earShape: 'tall',
    earScale: 1.08,
    earSpacing: 1.04,
    earTilt: 0.05,
    earLengthMul: 1.12,
    earStyle: 'ears',
    tailStyle: 'curled',
    eyeOffsetY: -0.04,
    eyeSpacing: 1.0,
    eyeScale: 0.96,
    noseShape: 'round',
    mouthShape: 'smile',
    mouthScale: 1.12,
    whiskerLength: 0.35,
    eyebrowStyle: 'thick',
    bodyChubbiness: 1.04,
    hasMuzzle: true,
    hasBeak: false,
    flipperArms: false,
    hasVisor: false,
    defaultEarSpring: { stiffness: 2.2, dragForce: 0.50, gravityPower: 0.12, center: 'head' },
  },
  frog: {
    species: 'frog',
    faceShape: 'wide',
    headWidth: 1.24,
    jawSquareness: 0.28,
    earShape: 'round',
    earScale: 0.92,
    earSpacing: 1.12,
    earTilt: 0.0,
    earLengthMul: 0.78,
    earStyle: 'eye-domes',
    tailStyle: 'none',
    eyeOffsetY: -0.64,
    eyeSpacing: 1.18,
    eyeScale: 1.22,
    noseShape: 'none',
    mouthShape: 'smile',
    mouthScale: 1.48,
    whiskerLength: 0.0,
    eyebrowStyle: 'none',
    bodyChubbiness: 1.18,
    hasMuzzle: false,
    hasBeak: false,
    flipperArms: false,
    hasVisor: false,
    defaultEarSpring: { stiffness: 3.0, dragForce: 0.72, gravityPower: 0.05, center: 'head' },
  },
  penguin: {
    species: 'penguin',
    faceShape: 'oval',
    headWidth: 1.02,
    jawSquareness: 0.12,
    earShape: 'small',
    earScale: 0.55,
    earSpacing: 0.95,
    earTilt: 0.25,
    earLengthMul: 0.5,
    earStyle: 'none',
    tailStyle: 'wedge',
    eyeOffsetY: -0.08,
    eyeSpacing: 0.96,
    eyeScale: 0.94,
    noseShape: 'none',
    mouthShape: 'none',
    mouthScale: 0.90,
    whiskerLength: 0.0,
    eyebrowStyle: 'none',
    bodyChubbiness: 1.20,
    hasMuzzle: false,
    hasBeak: true,
    flipperArms: true,
    hasVisor: false,
    defaultEarSpring: { stiffness: 3.2, dragForce: 0.80, gravityPower: 0.0, center: 'head' },
  },
  robot: {
    species: 'robot',
    faceShape: 'square',
    headWidth: 1.14,
    jawSquareness: 0.88,
    earShape: 'small',
    earScale: 0.85,
    earSpacing: 0.86,
    earTilt: 0.0,
    earLengthMul: 1.25,
    earStyle: 'antenna',
    tailStyle: 'plug',
    eyeOffsetY: 0.0,
    eyeSpacing: 1.02,
    eyeScale: 1.04,
    noseShape: 'none',
    mouthShape: 'flat',
    mouthScale: 0.92,
    whiskerLength: 0.0,
    eyebrowStyle: 'none',
    bodyChubbiness: 1.02,
    hasMuzzle: false,
    hasBeak: false,
    flipperArms: false,
    hasVisor: true,
    defaultEarSpring: { stiffness: 2.4, dragForce: 0.30, gravityPower: 0.10, center: 'head' },
  },
};

export function isSpeciesArchetype(raw: unknown): raw is SpeciesArchetype {
  return typeof raw === 'string' && (SPECIES_ARCHETYPES as readonly string[]).includes(raw.trim().toLowerCase());
}

export function normalizeSpeciesArchetype(raw: unknown): SpeciesArchetype {
  if (typeof raw !== 'string') return 'cat';
  const clean = raw.trim().toLowerCase();
  return (SPECIES_ARCHETYPES as readonly string[]).includes(clean)
    ? (clean as SpeciesArchetype)
    : 'cat';
}

export function getArchetypeAnatomy(species: SpeciesArchetype | undefined | null): ArchetypeAnatomySpec {
  return ARCHETYPE_SPECS[species && species in ARCHETYPE_SPECS ? species : 'cat'];
}

export function validateEarSpring(
  raw: unknown,
): { ok: true; value: EarSpringConfig } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return {
      ok: true,
      value: { stiffness: 1.8, dragForce: 0.45, gravityPower: 0.15, center: 'head' },
    };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'earSpring must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const stiffness = obj.stiffness ?? 1.8;
  const dragForce = obj.dragForce ?? 0.45;
  const gravityPower = obj.gravityPower ?? 0.15;
  const center = obj.center ?? 'head';

  if (typeof stiffness !== 'number' || !Number.isFinite(stiffness) || stiffness < 0 || stiffness > 4.0) {
    return {
      ok: false,
      error: `earSpring.stiffness must be within 0.0..=4.0 (got ${String(stiffness)}).`,
    };
  }
  if (typeof dragForce !== 'number' || !Number.isFinite(dragForce) || dragForce < 0 || dragForce > 1.0) {
    return {
      ok: false,
      error: `earSpring.dragForce must be within 0.0..=1.0 (got ${String(dragForce)}).`,
    };
  }
  if (typeof gravityPower !== 'number' || !Number.isFinite(gravityPower) || gravityPower < 0 || gravityPower > 2.0) {
    return {
      ok: false,
      error: `earSpring.gravityPower must be within 0.0..=2.0 (got ${String(gravityPower)}).`,
    };
  }
  if (center !== 'head' && center !== 'world') {
    return {
      ok: false,
      error: `earSpring.center must be 'head' or 'world' (got ${String(center)}).`,
    };
  }
  return {
    ok: true,
    value: { stiffness, dragForce, gravityPower, center },
  };
}

export function resolveEarSpring(
  raw: Partial<EarSpringConfig> | undefined | null,
  species: SpeciesArchetype = 'cat',
): EarSpringConfig {
  const base = getArchetypeAnatomy(species).defaultEarSpring;
  if (!raw || typeof raw !== 'object') return { ...base };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const stiffness =
    typeof raw.stiffness === 'number' && Number.isFinite(raw.stiffness)
      ? clamp(raw.stiffness, 0, 4.0)
      : base.stiffness;
  const dragForce =
    typeof raw.dragForce === 'number' && Number.isFinite(raw.dragForce)
      ? clamp(raw.dragForce, 0, 1.0)
      : base.dragForce;
  const gravityPower =
    typeof raw.gravityPower === 'number' && Number.isFinite(raw.gravityPower)
      ? clamp(raw.gravityPower, 0, 2.0)
      : base.gravityPower;
  const center: EarSpringCenter = raw.center === 'world' ? 'world' : 'head';
  return { stiffness, dragForce, gravityPower, center };
}

export interface EarVerletState {
  angle: number;
  prevAngle: number;
  prevHeadX: number;
  prevHeadY: number;
  prevHeadRotZ: number;
  initialized: boolean;
}

export function createEarVerletState(): EarVerletState {
  return {
    angle: 0,
    prevAngle: 0,
    prevHeadX: 0,
    prevHeadY: 0,
    prevHeadRotZ: 0,
    initialized: false,
  };
}

/**
 * VRM SpringBone-compliant Verlet secondary-motion integrator for ears & antennas.
 * When `config.center === 'head'` (default), whole-body vertical/horizontal jumps (`headX`, `headY`)
 * are decoupled so jumping never causes uncontrolled ear whipping; only head angular motion drives sway.
 */
export function stepEarVerletSpring(
  state: EarVerletState,
  headPos: { x: number; y: number },
  headRotZ: number,
  config: EarSpringConfig,
  dtRaw: number,
  sideSign: -1 | 1 = 1,
): number {
  const dt = Math.max(0.001, Math.min(0.05, Number.isFinite(dtRaw) ? dtRaw : 0.016));
  if (!state.initialized) {
    state.initialized = true;
    state.prevHeadX = headPos.x;
    state.prevHeadY = headPos.y;
    state.prevHeadRotZ = headRotZ;
    state.angle = 0;
    state.prevAngle = 0;
    return 0;
  }

  const dRot = headRotZ - state.prevHeadRotZ;
  const dWorldX = config.center === 'world' ? headPos.x - state.prevHeadX : 0;
  const dWorldY = config.center === 'world' ? headPos.y - state.prevHeadY : 0;

  state.prevHeadX = headPos.x;
  state.prevHeadY = headPos.y;
  state.prevHeadRotZ = headRotZ;

  const drag = Math.max(0, Math.min(1, config.dragForce));
  const stiffness = Math.max(0, Math.min(4, config.stiffness));
  const gravity = Math.max(0, Math.min(2, config.gravityPower));

  const inertia = (state.angle - state.prevAngle) * (1 - drag);
  const externalImpulse = -dRot * 0.55 - dWorldX * 0.25 + sideSign * dWorldY * 0.22;
  const restoring = -state.angle * (stiffness * 9.5) * dt * dt;
  const gravPull = sideSign * gravity * 1.4 * dt * dt;

  const next = Math.max(-0.82, Math.min(0.82, state.angle + inertia + externalImpulse + restoring + gravPull));
  state.prevAngle = state.angle;
  state.angle = next;
  return next;
}

export interface ArchetypeOverlay2DColors {
  fur: string;
  secondary: string;
  accent: string;
  eyeTop?: string;
  pupil?: string;
  outline?: string;
  mouth?: string;
  eyeSquint?: number;
  laughOpen?: number;
  cheekPuff?: number;
}

export function drawArchetypeOverlay2D(
  ctx: CanvasRenderingContext2D,
  species: SpeciesArchetype,
  headCenter: { x: number; y: number },
  headRadius: number,
  colors: ArchetypeOverlay2DColors,
): void {
  if (species === 'cat') return;
  ctx.save();
  if (species === 'bear') {
    ctx.fillStyle = colors.secondary || '#f7efe2';
    ctx.beginPath();
    ctx.ellipse(headCenter.x, headCenter.y + headRadius * 0.18, headRadius * 0.34, headRadius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (species === 'penguin') {
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(headCenter.x - headRadius * 0.20, headCenter.y + headRadius * 0.06);
    ctx.lineTo(headCenter.x + headRadius * 0.20, headCenter.y + headRadius * 0.06);
    ctx.lineTo(headCenter.x, headCenter.y + headRadius * 0.28);
    ctx.closePath();
    ctx.fill();
  } else if (species === 'frog') {
    const outline = colors.outline || '#6b4c12';
    const eyeFill = colors.eyeTop || '#52e024';
    const pupilFill = colors.pupil || '#111827';
    const squint = Math.max(0, Math.min(0.85, colors.eyeSquint ?? 0));
    const laugh = Math.max(0, Math.min(1, colors.laughOpen ?? 0));
    const puff = Math.max(0, Math.min(1, colors.cheekPuff ?? 0));

    // 1) Puffy vocal-sac frog cheeks on both sides of the wide face
    for (const s of [-1, 1] as const) {
      const cx = headCenter.x + s * headRadius * (0.86 + puff * 0.08);
      const cy = headCenter.y + headRadius * 0.10;
      const rx = headRadius * (0.28 + puff * 0.08);
      const ry = headRadius * (0.22 + puff * 0.06);
      ctx.fillStyle = colors.fur;
      ctx.strokeStyle = outline;
      ctx.lineWidth = Math.max(1.4, headRadius * 0.042);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2) Signature Naiwa bulging top-mounted goggle eye domes + emerald sclera + pupils + deadpan eyelids
    for (const s of [-1, 1] as const) {
      const ex = headCenter.x + s * headRadius * 0.52;
      const ey = headCenter.y - headRadius * 0.72;
      const domeR = headRadius * 0.36;
      const scleraR = domeR * 0.76;

      ctx.fillStyle = colors.fur;
      ctx.strokeStyle = outline;
      ctx.lineWidth = Math.max(1.6, headRadius * 0.048);
      ctx.beginPath();
      ctx.arc(ex, ey, domeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = eyeFill;
      ctx.beginPath();
      ctx.arc(ex - s * domeR * 0.04, ey + domeR * 0.03, scleraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, headRadius * 0.035);
      ctx.stroke();

      // Round expressive pupil + crisp specular catchlights
      ctx.fillStyle = pupilFill;
      ctx.beginPath();
      ctx.arc(ex - s * domeR * 0.06, ey + domeR * 0.04, scleraR * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - s * domeR * 0.06 + scleraR * 0.22, ey - scleraR * 0.20, scleraR * 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Half-lidded deadpan / squinting frog upper eyelid
      if (squint > 0.06) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ex - s * domeR * 0.04, ey + domeR * 0.03, scleraR * 1.02, 0, Math.PI * 2);
        ctx.clip();
        const lidBottom = ey - scleraR + scleraR * 2.0 * Math.min(0.92, squint * 1.05);
        ctx.fillStyle = colors.secondary || colors.fur;
        ctx.fillRect(ex - domeR, ey - domeR, domeR * 2, lidBottom - (ey - domeR));
        ctx.strokeStyle = outline;
        ctx.lineWidth = Math.max(1.4, headRadius * 0.042);
        ctx.beginPath();
        ctx.moveTo(ex - domeR, lidBottom);
        ctx.lineTo(ex + domeR, lidBottom);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3) Wide frog mouth: belly-laugh open mouth or deadpan flat line or wide U-grin
    const mouthY = headCenter.y + headRadius * 0.16;
    const mouthW = headRadius * 0.62;
    ctx.strokeStyle = colors.mouth || outline;
    ctx.lineWidth = Math.max(2.0, headRadius * 0.06);
    ctx.lineCap = 'round';
    if (laugh > 0.18) {
      const openH = headRadius * (0.22 + laugh * 0.34);
      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.moveTo(headCenter.x - mouthW, mouthY - headRadius * 0.04);
      ctx.quadraticCurveTo(headCenter.x, mouthY + openH * 1.45, headCenter.x + mouthW, mouthY - headRadius * 0.04);
      ctx.quadraticCurveTo(headCenter.x, mouthY + headRadius * 0.05, headCenter.x - mouthW, mouthY - headRadius * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(headCenter.x, mouthY + openH * 0.56, mouthW * 0.48, openH * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (squint > 0.45) {
      ctx.beginPath();
      ctx.moveTo(headCenter.x - mouthW * 0.85, mouthY + headRadius * 0.04);
      ctx.lineTo(headCenter.x + mouthW * 0.85, mouthY + headRadius * 0.04);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(headCenter.x - mouthW, mouthY - headRadius * 0.04);
      ctx.quadraticCurveTo(headCenter.x, mouthY + headRadius * 0.28, headCenter.x + mouthW, mouthY - headRadius * 0.04);
      ctx.stroke();
    }
  } else if (species === 'robot') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(headCenter.x, headCenter.y - headRadius * 0.88);
    ctx.lineTo(headCenter.x, headCenter.y - headRadius * 1.28);
    ctx.stroke();
    ctx.fillStyle = colors.accent || '#38bdf8';
    ctx.beginPath();
    ctx.arc(headCenter.x, headCenter.y - headRadius * 1.33, headRadius * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    const vw = headRadius * 1.24;
    const vh = headRadius * 0.44;
    ctx.beginPath();
    ctx.roundRect(headCenter.x - vw * 0.5, headCenter.y - vh * 0.55, vw, vh, 8);
    ctx.fill();
  }
  ctx.restore();
}
