import { sanitizeStudioId } from './accessories.ts';

export const ACTION_CHANNELS = [
  'bodyPosX',
  'bodyPosY',
  'bodyPosZ',
  'bodyRotX',
  'bodyRotY',
  'bodyRotZ',
  'headRotX',
  'headRotY',
  'headRotZ',
  'earLRotZ',
  'earRRotZ',
  'pawLPress',
  'pawRPress',
  'tailWag',
  'eyeSquint',
] as const;

export type ActionChannel = (typeof ACTION_CHANNELS)[number];

export const ACTION_EASINGS = ['linear', 'easeIn', 'easeOut', 'easeInOut'] as const;
export type ActionEasing = (typeof ACTION_EASINGS)[number];

export const ACTION_PARTICLES = ['heart', 'sparkle', 'steam', 'anger-vein', 'music-note'] as const;
export type ActionParticleKind = (typeof ACTION_PARTICLES)[number];

export const ACTION_SOUNDS = ['chirp', 'purr', 'yowl', 'tap'] as const;
export type ActionSoundKind = (typeof ACTION_SOUNDS)[number];

export const RESERVED_BUILTIN_EMOTION_IDS = [
  'happy',
  'pet',
  'angry',
  'boop',
  'chin',
  'dizzy',
  'curious',
  'sleep',
  'wake',
  'tail_pat',
] as const;

export const ACTION_CHANNEL_BOUNDS: Record<ActionChannel, readonly [number, number]> = {
  bodyPosX: [-0.85, 0.85],
  bodyPosY: [-0.35, 1.10],
  bodyPosZ: [-0.65, 0.65],
  bodyRotX: [-0.75, 0.75],
  bodyRotY: [-0.75, 0.75],
  bodyRotZ: [-0.75, 0.75],
  headRotX: [-0.85, 0.85],
  headRotY: [-0.85, 0.85],
  headRotZ: [-0.85, 0.85],
  earLRotZ: [-0.95, 0.95],
  earRRotZ: [-0.95, 0.95],
  pawLPress: [0.0, 1.0],
  pawRPress: [0.0, 1.0],
  tailWag: [-1.0, 1.0],
  eyeSquint: [0.0, 1.0],
};

export interface ActionKeyframe {
  atMs: number;
  value: number;
  easing?: ActionEasing;
}

export interface ActionEvent {
  atMs: number;
  particle?: ActionParticleKind;
  sound?: ActionSoundKind;
  count?: number;
}

export interface CustomActionDef {
  id: string;
  name: string;
  durationMs: number;
  loop?: boolean;
  maxCycles?: number;
  priority?: number;
  builtin?: boolean;
  tracks: Partial<Record<ActionChannel, ActionKeyframe[]>>;
  events?: ActionEvent[];
}

export type ActionPoseSample = Record<ActionChannel, number>;

export function zeroActionPose(): ActionPoseSample {
  return {
    bodyPosX: 0,
    bodyPosY: 0,
    bodyPosZ: 0,
    bodyRotX: 0,
    bodyRotY: 0,
    bodyRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    earLRotZ: 0,
    earRRotZ: 0,
    pawLPress: 0,
    pawRPress: 0,
    tailWag: 0,
    eyeSquint: 0,
  };
}

export function clampActionChannel(channel: ActionChannel, raw: number): number {
  const [lo, hi] = ACTION_CHANNEL_BOUNDS[channel];
  if (!Number.isFinite(raw)) return 0;
  return Math.max(lo, Math.min(hi, raw));
}

export function applyEasing(tRaw: number, mode: ActionEasing = 'linear'): number {
  const t = Math.max(0, Math.min(1, tRaw));
  switch (mode) {
    case 'easeIn':
      return t * t;
    case 'easeOut':
      return 1 - (1 - t) * (1 - t);
    case 'easeInOut':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'linear':
    default:
      return t;
  }
}

export function sampleChannelTrack(
  channel: ActionChannel,
  keyframes: readonly ActionKeyframe[] | undefined,
  timeMs: number,
): number {
  if (!keyframes || keyframes.length === 0) return 0;
  if (keyframes.length === 1 || timeMs <= keyframes[0].atMs) {
    return clampActionChannel(channel, keyframes[0].value);
  }
  const last = keyframes[keyframes.length - 1];
  if (timeMs >= last.atMs) {
    return clampActionChannel(channel, last.value);
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (timeMs >= a.atMs && timeMs <= b.atMs) {
      const span = Math.max(1e-6, b.atMs - a.atMs);
      const u = applyEasing((timeMs - a.atMs) / span, b.easing ?? a.easing ?? 'linear');
      return clampActionChannel(channel, a.value + (b.value - a.value) * u);
    }
  }
  return clampActionChannel(channel, last.value);
}

export function sampleActionPose(def: CustomActionDef, localMs: number): ActionPoseSample {
  const pose = zeroActionPose();
  const clampedMs = Math.max(0, Math.min(def.durationMs, localMs));
  for (const ch of ACTION_CHANNELS) {
    const track = def.tracks[ch];
    if (track && track.length > 0) {
      pose[ch] = sampleChannelTrack(ch, track, clampedMs);
    }
  }
  return pose;
}

export function validateCustomAction(
  raw: unknown,
  allowReservedBuiltin = false,
): { ok: true; value: CustomActionDef } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Custom action definition must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? sanitizeStudioId(obj.id) : '';
  if (!id || !/^[a-z0-9]/.test(id)) {
    return { ok: false, error: 'Action id must start with an ASCII letter or digit.' };
  }
  if (!allowReservedBuiltin && (RESERVED_BUILTIN_EMOTION_IDS as readonly string[]).includes(id)) {
    return { ok: false, error: `Action id '${id}' is a reserved built-in emotion.` };
  }

  const durationMs = obj.durationMs;
  if (
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs < 100 ||
    durationMs > 30_000
  ) {
    return {
      ok: false,
      error: `Action durationMs must be within 100..=30000 (got ${String(durationMs)}).`,
    };
  }

  const loop = Boolean(obj.loop);
  let maxCycles: number | undefined;
  if (loop) {
    if (
      typeof obj.maxCycles !== 'number' ||
      !Number.isInteger(obj.maxCycles) ||
      obj.maxCycles < 1 ||
      obj.maxCycles > 60
    ) {
      return {
        ok: false,
        error: 'When loop is true, maxCycles is required and must be an integer within 1..=60.',
      };
    }
    maxCycles = obj.maxCycles;
  } else if (obj.maxCycles !== undefined && obj.maxCycles !== null) {
    if (
      typeof obj.maxCycles !== 'number' ||
      !Number.isInteger(obj.maxCycles) ||
      obj.maxCycles < 1 ||
      obj.maxCycles > 60
    ) {
      return { ok: false, error: 'maxCycles must be an integer within 1..=60.' };
    }
    maxCycles = obj.maxCycles;
  }

  let priority = 10;
  if (obj.priority !== undefined) {
    if (typeof obj.priority !== 'number' || !Number.isFinite(obj.priority) || obj.priority < 0 || obj.priority > 100) {
      return { ok: false, error: 'Action priority must be within 0..=100.' };
    }
    priority = Math.round(obj.priority);
  }

  if (!obj.tracks || typeof obj.tracks !== 'object' || Array.isArray(obj.tracks)) {
    return { ok: false, error: 'Action tracks must be a channel-to-keyframes object.' };
  }
  const tracksOut: Partial<Record<ActionChannel, ActionKeyframe[]>> = {};
  let channelCount = 0;
  for (const [chKey, rawFrames] of Object.entries(obj.tracks as Record<string, unknown>)) {
    if (!(ACTION_CHANNELS as readonly string[]).includes(chKey)) {
      return { ok: false, error: `Unknown ActionChannel '${chKey}'.` };
    }
    if (!Array.isArray(rawFrames) || rawFrames.length === 0 || rawFrames.length > 64) {
      return { ok: false, error: `Track '${chKey}' must contain 1..=64 keyframes.` };
    }
    const ch = chKey as ActionChannel;
    const frames: ActionKeyframe[] = [];
    for (let i = 0; i < rawFrames.length; i++) {
      const kf = rawFrames[i];
      if (!kf || typeof kf !== 'object' || Array.isArray(kf)) {
        return { ok: false, error: `Track '${chKey}'[${i}] must be an object.` };
      }
      const ko = kf as Record<string, unknown>;
      if (typeof ko.atMs !== 'number' || !Number.isFinite(ko.atMs) || ko.atMs < 0 || ko.atMs > durationMs) {
        return { ok: false, error: `Track '${chKey}'[${i}].atMs must be within 0..=${durationMs}.` };
      }
      if (typeof ko.value !== 'number' || !Number.isFinite(ko.value)) {
        return { ok: false, error: `Track '${chKey}'[${i}].value must be a finite number.` };
      }
      let easing: ActionEasing | undefined;
      if (ko.easing !== undefined) {
        if (typeof ko.easing !== 'string' || !(ACTION_EASINGS as readonly string[]).includes(ko.easing)) {
          return { ok: false, error: `Track '${chKey}'[${i}].easing must be one of ${ACTION_EASINGS.join(', ')}.` };
        }
        easing = ko.easing as ActionEasing;
      }
      frames.push({
        atMs: ko.atMs,
        value: clampActionChannel(ch, ko.value),
        easing,
      });
    }
    frames.sort((a, b) => a.atMs - b.atMs);
    for (let i = 1; i < frames.length; i++) {
      if (Math.abs(frames[i].atMs - frames[i - 1].atMs) < 1e-6) {
        return {
          ok: false,
          error: `Track '${chKey}' contains duplicate keyframe timestamp atMs=${frames[i].atMs}.`,
        };
      }
    }
    tracksOut[ch] = frames;
    channelCount++;
  }
  if (channelCount === 0) {
    return { ok: false, error: 'Action tracks must define at least one channel.' };
  }

  const eventsOut: ActionEvent[] = [];
  if (obj.events !== undefined) {
    if (!Array.isArray(obj.events) || obj.events.length > 32) {
      return { ok: false, error: 'Action events must be an array of at most 32 entries.' };
    }
    for (let i = 0; i < obj.events.length; i++) {
      const ev = obj.events[i];
      if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
        return { ok: false, error: `events[${i}] must be an object.` };
      }
      const eo = ev as Record<string, unknown>;
      if (typeof eo.atMs !== 'number' || !Number.isFinite(eo.atMs) || eo.atMs < 0 || eo.atMs > durationMs) {
        return { ok: false, error: `events[${i}].atMs must be within 0..=${durationMs}.` };
      }
      let particle: ActionParticleKind | undefined;
      if (eo.particle !== undefined) {
        if (typeof eo.particle !== 'string' || !(ACTION_PARTICLES as readonly string[]).includes(eo.particle)) {
          return { ok: false, error: `events[${i}].particle must be one of ${ACTION_PARTICLES.join(', ')}.` };
        }
        particle = eo.particle as ActionParticleKind;
      }
      let sound: ActionSoundKind | undefined;
      if (eo.sound !== undefined) {
        if (typeof eo.sound !== 'string' || !(ACTION_SOUNDS as readonly string[]).includes(eo.sound)) {
          return { ok: false, error: `events[${i}].sound must be one of ${ACTION_SOUNDS.join(', ')}.` };
        }
        sound = eo.sound as ActionSoundKind;
      }
      if (!particle && !sound) {
        return { ok: false, error: `events[${i}] must specify at least a particle or sound.` };
      }
      const count =
        typeof eo.count === 'number' && Number.isFinite(eo.count)
          ? Math.max(1, Math.min(12, Math.round(eo.count)))
          : 3;
      eventsOut.push({ atMs: eo.atMs, particle, sound, count });
    }
    eventsOut.sort((a, b) => a.atMs - b.atMs);
  }

  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 48)
      : id;

  return {
    ok: true,
    value: {
      id,
      name,
      durationMs: Math.round(durationMs),
      loop,
      maxCycles,
      priority,
      tracks: tracksOut,
      events: eventsOut.length > 0 ? eventsOut : undefined,
    },
  };
}

export const BUILTIN_ACTION_PRESETS: readonly CustomActionDef[] = [
  {
    id: 'cheer-jump',
    name: '欢呼跃起',
    durationMs: 1200,
    loop: false,
    priority: 20,
    builtin: true,
    tracks: {
      bodyPosY: [
        { atMs: 0, value: 0 },
        { atMs: 180, value: -0.08, easing: 'easeOut' },
        { atMs: 520, value: 0.48, easing: 'easeOut' },
        { atMs: 920, value: -0.04, easing: 'easeIn' },
        { atMs: 1200, value: 0, easing: 'easeOut' },
      ],
      headRotX: [
        { atMs: 0, value: 0 },
        { atMs: 500, value: -0.26, easing: 'easeOut' },
        { atMs: 1200, value: 0, easing: 'easeInOut' },
      ],
      earLRotZ: [
        { atMs: 0, value: 0 },
        { atMs: 500, value: 0.25, easing: 'easeOut' },
        { atMs: 1200, value: 0 },
      ],
      earRRotZ: [
        { atMs: 0, value: 0 },
        { atMs: 500, value: -0.25, easing: 'easeOut' },
        { atMs: 1200, value: 0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0 },
        { atMs: 360, value: 0.85 },
        { atMs: 1200, value: 0 },
      ],
      tailWag: [
        { atMs: 0, value: 0 },
        { atMs: 400, value: 0.8 },
        { atMs: 800, value: -0.8 },
        { atMs: 1200, value: 0 },
      ],
    },
    events: [
      { atMs: 320, particle: 'sparkle', sound: 'chirp', count: 5 },
      { atMs: 540, particle: 'heart', count: 3 },
    ],
  },
  {
    id: 'coffee-sip',
    name: '端杯抿咖啡',
    durationMs: 2200,
    loop: false,
    priority: 15,
    builtin: true,
    tracks: {
      pawLPress: [
        { atMs: 0, value: 0 },
        { atMs: 450, value: 0.85, easing: 'easeInOut' },
        { atMs: 1650, value: 0.85 },
        { atMs: 2200, value: 0, easing: 'easeOut' },
      ],
      headRotX: [
        { atMs: 0, value: 0 },
        { atMs: 500, value: 0.16, easing: 'easeInOut' },
        { atMs: 1100, value: -0.14, easing: 'easeInOut' },
        { atMs: 1700, value: 0.10, easing: 'easeInOut' },
        { atMs: 2200, value: 0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0 },
        { atMs: 600, value: 0.78 },
        { atMs: 1750, value: 0.78 },
        { atMs: 2200, value: 0 },
      ],
    },
    events: [
      { atMs: 650, particle: 'steam', sound: 'purr', count: 3 },
      { atMs: 1550, particle: 'heart', count: 2 },
    ],
  },
  {
    id: 'proud-nod',
    name: '得意点头',
    durationMs: 1400,
    loop: false,
    priority: 15,
    builtin: true,
    tracks: {
      headRotX: [
        { atMs: 0, value: 0 },
        { atMs: 260, value: 0.28, easing: 'easeOut' },
        { atMs: 520, value: -0.10, easing: 'easeInOut' },
        { atMs: 820, value: 0.26, easing: 'easeOut' },
        { atMs: 1400, value: 0, easing: 'easeOut' },
      ],
      bodyRotZ: [
        { atMs: 0, value: 0 },
        { atMs: 450, value: 0.08, easing: 'easeInOut' },
        { atMs: 950, value: -0.06, easing: 'easeInOut' },
        { atMs: 1400, value: 0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0 },
        { atMs: 240, value: 0.72 },
        { atMs: 1150, value: 0.72 },
        { atMs: 1400, value: 0 },
      ],
    },
    events: [{ atMs: 280, particle: 'sparkle', sound: 'chirp', count: 4 }],
  },
  {
    id: 'rage-typing',
    name: '暴风敲键',
    durationMs: 600,
    loop: true,
    maxCycles: 4,
    priority: 25,
    builtin: true,
    tracks: {
      pawLPress: [
        { atMs: 0, value: 1.0 },
        { atMs: 150, value: 0.0 },
        { atMs: 300, value: 1.0 },
        { atMs: 450, value: 0.0 },
        { atMs: 600, value: 1.0 },
      ],
      pawRPress: [
        { atMs: 0, value: 0.0 },
        { atMs: 150, value: 1.0 },
        { atMs: 300, value: 0.0 },
        { atMs: 450, value: 1.0 },
        { atMs: 600, value: 0.0 },
      ],
      bodyRotX: [
        { atMs: 0, value: 0.14 },
        { atMs: 300, value: 0.22 },
        { atMs: 600, value: 0.14 },
      ],
      earLRotZ: [
        { atMs: 0, value: -0.35 },
        { atMs: 600, value: -0.35 },
      ],
      earRRotZ: [
        { atMs: 0, value: 0.35 },
        { atMs: 600, value: 0.35 },
      ],
      tailWag: [
        { atMs: 0, value: -0.9 },
        { atMs: 300, value: 0.9 },
        { atMs: 600, value: -0.9 },
      ],
    },
    events: [
      { atMs: 80, particle: 'anger-vein', sound: 'tap', count: 2 },
      { atMs: 380, sound: 'tap', count: 1 },
    ],
  },
  {
    id: 'wave-hello',
    name: '挥爪打招呼',
    durationMs: 1600,
    loop: false,
    priority: 18,
    builtin: true,
    tracks: {
      pawRPress: [
        { atMs: 0, value: 0 },
        { atMs: 250, value: 0.9, easing: 'easeOut' },
        { atMs: 1350, value: 0.9 },
        { atMs: 1600, value: 0, easing: 'easeIn' },
      ],
      headRotZ: [
        { atMs: 0, value: 0 },
        { atMs: 350, value: 0.22, easing: 'easeInOut' },
        { atMs: 750, value: -0.18, easing: 'easeInOut' },
        { atMs: 1150, value: 0.20, easing: 'easeInOut' },
        { atMs: 1600, value: 0 },
      ],
      eyeSquint: [
        { atMs: 0, value: 0 },
        { atMs: 300, value: 0.7 },
        { atMs: 1300, value: 0.7 },
        { atMs: 1600, value: 0 },
      ],
    },
    events: [{ atMs: 260, particle: 'heart', sound: 'chirp', count: 3 }],
  },
  {
    id: 'headbang',
    name: '节奏摇滚',
    durationMs: 720,
    loop: true,
    maxCycles: 4,
    priority: 22,
    builtin: true,
    tracks: {
      headRotX: [
        { atMs: 0, value: -0.24, easing: 'easeInOut' },
        { atMs: 360, value: 0.38, easing: 'easeInOut' },
        { atMs: 720, value: -0.24, easing: 'easeInOut' },
      ],
      bodyPosY: [
        { atMs: 0, value: 0.08 },
        { atMs: 360, value: -0.05 },
        { atMs: 720, value: 0.08 },
      ],
      tailWag: [
        { atMs: 0, value: -0.7 },
        { atMs: 360, value: 0.7 },
        { atMs: 720, value: -0.7 },
      ],
    },
    events: [{ atMs: 340, particle: 'music-note', count: 2 }],
  },
];

export function resolveActionCatalog(customList?: readonly CustomActionDef[] | null): Map<string, CustomActionDef> {
  const map = new Map<string, CustomActionDef>();
  for (const preset of BUILTIN_ACTION_PRESETS) {
    map.set(preset.id, preset);
  }
  if (Array.isArray(customList)) {
    for (const item of customList) {
      const check = validateCustomAction(item, false);
      if (check.ok) {
        map.set(check.value.id, { ...check.value, builtin: false });
      }
    }
  }
  return map;
}

export class ActionTimelinePlayer {
  private activeDef: CustomActionDef | null = null;
  private cycleIndex = 0;
  private localMs = 0;
  private started = false;

  public get activeActionId(): string | null {
    return this.activeDef?.id ?? null;
  }

  public isActive(): boolean {
    return this.activeDef !== null;
  }

  public stop(): void {
    this.activeDef = null;
    this.cycleIndex = 0;
    this.localMs = 0;
    this.started = false;
  }

  public trigger(def: CustomActionDef): boolean {
    if (this.activeDef) {
      const curPrio = this.activeDef.priority ?? 10;
      const nextPrio = def.priority ?? 10;
      if (nextPrio < curPrio) {
        return false;
      }
    }
    this.activeDef = def;
    this.cycleIndex = 0;
    this.localMs = 0;
    this.started = false;
    return true;
  }

  /**
   * Pure deterministic `dt` evaluation (zero `setTimeout` chains).
   */
  public step(dtSec: number): {
    active: boolean;
    actionId: string | null;
    pose: ActionPoseSample;
    firedEvents: ActionEvent[];
  } {
    const def = this.activeDef;
    if (!def) {
      return { active: false, actionId: null, pose: zeroActionPose(), firedEvents: [] };
    }
    const dtMs = Math.max(0, Math.min(250, (Number.isFinite(dtSec) ? dtSec : 0) * 1000));
    const maxCycles = def.loop ? Math.max(1, Math.min(60, def.maxCycles ?? 1)) : 1;
    const fired: ActionEvent[] = [];

    if (!this.started) {
      this.started = true;
      if (def.events) {
        for (const ev of def.events) {
          if (ev.atMs === 0) fired.push(ev);
        }
      }
    }

    let remaining = dtMs;
    while (remaining > 0 && this.activeDef === def) {
      const prev = this.localMs;
      const space = def.durationMs - prev;
      if (remaining < space) {
        const next = prev + remaining;
        if (def.events) {
          for (const ev of def.events) {
            if (ev.atMs > prev && ev.atMs <= next) fired.push(ev);
          }
        }
        this.localMs = next;
        remaining = 0;
      } else {
        if (def.events) {
          for (const ev of def.events) {
            if (ev.atMs > prev && ev.atMs <= def.durationMs) fired.push(ev);
          }
        }
        remaining -= space;
        this.cycleIndex += 1;
        if (this.cycleIndex >= maxCycles) {
          const finalPose = sampleActionPose(def, def.durationMs);
          this.stop();
          return {
            active: false,
            actionId: def.id,
            pose: finalPose,
            firedEvents: fired,
          };
        }
        this.localMs = 0;
        if (def.events) {
          for (const ev of def.events) {
            if (ev.atMs === 0) fired.push(ev);
          }
        }
      }
    }

    return {
      active: true,
      actionId: def.id,
      pose: sampleActionPose(def, this.localMs),
      firedEvents: fired,
    };
  }
}
