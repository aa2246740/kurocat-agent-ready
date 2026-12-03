#!/usr/bin/env node
/**
 * Zero-dependency Studio Pack CLI validator (`build-tools`).
 * Enforces 65,536-byte payload ceiling and full Customization Studio invariants:
 * - speciesArchetype, earSpring (stiffness 0..=4.0, dragForce 0..=1.0, center 'head'|'world'), spritePack URI safety
 * - customActions (durationMs 100..=30000, loop=true requires integer maxCycles 1..=60, 15 ActionChannels)
 * - customAccessories (1..=24 primitives) & 5-slot mutual exclusivity
 * - keyRotations (any non-zero r MUST explicitly provide finite rx and ry pivot coordinates)
 */

import fs from 'node:fs';

const MAX_STUDIO_PACK_BYTES = 65_536;
const SPECIES = new Set(['cat', 'bunny', 'bear', 'shiba', 'frog', 'penguin', 'robot']);
const SLOTS = new Set(['head_top', 'eyes', 'neck', 'desk_left', 'desk_right']);
const PRIMS = new Set(['cylinder', 'sphere', 'box', 'cone', 'torus']);
const CHANNELS = new Set([
  'bodyPosX', 'bodyPosY', 'bodyPosZ',
  'bodyRotX', 'bodyRotY', 'bodyRotZ',
  'headRotX', 'headRotY', 'headRotZ',
  'earLRotZ', 'earRRotZ',
  'pawLPress', 'pawRPress',
  'tailWag', 'eyeSquint',
]);
const EASINGS = new Set(['linear', 'easeIn', 'easeOut', 'easeInOut']);
const PARTICLES = new Set(['heart', 'sparkle', 'steam', 'anger-vein', 'music-note']);
const SOUNDS = new Set(['chirp', 'purr', 'yowl', 'tap']);
const RESERVED_EMOTIONS = new Set([
  'happy', 'pet', 'angry', 'boop', 'chin', 'dizzy', 'curious', 'sleep', 'wake', 'tail_pat',
]);
const BUILTIN_ACC_SLOTS = new Map([
  ['top-hat', 'head_top'],
  ['wizard-hat', 'head_top'],
  ['party-crown', 'head_top'],
  ['beret', 'head_top'],
  ['propeller-cap', 'head_top'],
  ['straw-hat', 'head_top'],
  ['round-glasses', 'eyes'],
  ['pixel-shades', 'eyes'],
  ['cyber-visor', 'eyes'],
  ['monocle', 'eyes'],
  ['heart-glasses', 'eyes'],
  ['bow-tie', 'neck'],
  ['cozy-scarf', 'neck'],
  ['pearl-collar', 'neck'],
  ['coffee-mug', 'desk_left'],
  ['boba-tea', 'desk_right'],
  ['succulent-plant', 'desk_left'],
  ['mini-bongo', 'desk_right'],
  ['rubber-duck', 'desk_right'],
]);

function isFiniteIn(v, lo, hi) {
  return typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
}

function isValidColor(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return true;
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (!m || s.length > 48) return false;
  const isRgba = /^rgba\(/i.test(s);
  const parts = m[1].split(',').map((p) => p.trim());
  if (parts.length !== (isRgba ? 4 : 3)) return false;
  for (let i = 0; i < 3; i++) {
    if (!/^\d+$/.test(parts[i])) return false;
    const n = Number(parts[i]);
    if (n < 0 || n > 255) return false;
  }
  if (isRgba) {
    const a = Number(parts[3]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return false;
  }
  return true;
}

function isSafeSpriteUri(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s || s.length > 262_144) return false;
  if (/^data:image\/(png|webp|jpeg|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return true;
  if (/^(javascript|vbscript|http|https|ftp|file):/i.test(s)) return false;
  if (s.includes('..') || s.includes('\\') || /[\x00-\x1f]/.test(s)) return false;
  return /\.(png|webp|jpg|jpeg|gif|svg)$/i.test(s) || s.startsWith('assets/') || s.startsWith('/assets/');
}

function isDeskSlot(s) {
  return s === 'desk_left' || s === 'desk_right';
}

function validatePackObject(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('Studio pack root must be a JSON object.');
  }

  if (doc.skin !== undefined) {
    const sk = doc.skin;
    if (!sk || typeof sk !== 'object' || Array.isArray(sk)) {
      throw new Error('skin must be an object.');
    }
    if (typeof sk.id !== 'string' || !sk.id.trim()) throw new Error('skin.id is required.');
    if (!isValidColor(sk.furColor)) throw new Error('skin.furColor must be a valid CSS color.');
    if (sk.speciesArchetype !== undefined && !SPECIES.has(String(sk.speciesArchetype).trim().toLowerCase())) {
      throw new Error(`Invalid skin.speciesArchetype '${sk.speciesArchetype}'.`);
    }
    if (sk.earSpring !== undefined) {
      const es = sk.earSpring;
      if (!es || typeof es !== 'object') throw new Error('skin.earSpring must be an object.');
      if (es.stiffness !== undefined && !isFiniteIn(es.stiffness, 0, 4.0)) {
        throw new Error('earSpring.stiffness must be within 0.0..=4.0.');
      }
      if (es.dragForce !== undefined && !isFiniteIn(es.dragForce, 0, 1.0)) {
        throw new Error('earSpring.dragForce must be within 0.0..=1.0.');
      }
      if (es.gravityPower !== undefined && !isFiniteIn(es.gravityPower, 0, 2.0)) {
        throw new Error('earSpring.gravityPower must be within 0.0..=2.0.');
      }
      if (es.center !== undefined && es.center !== 'head' && es.center !== 'world') {
        throw new Error("earSpring.center must be 'head' or 'world'.");
      }
    }
    if (sk.spritePack !== undefined) {
      const sp = sk.spritePack;
      if (!sp || typeof sp !== 'object' || !isSafeSpriteUri(sp.idle)) {
        throw new Error('spritePack.idle must be a safe data URI or relative asset path.');
      }
      for (const k of ['leftPaw', 'rightPaw', 'bothPaws', 'blink', 'happy', 'sleep']) {
        if (sp[k] !== undefined && sp[k] !== '' && !isSafeSpriteUri(sp[k])) {
          throw new Error(`spritePack.${k} URI is unsafe.`);
        }
      }
    }
  }

  const customActions = doc.customActions ?? [];
  if (!Array.isArray(customActions) || customActions.length > 128) {
    throw new Error('customActions must be an array of at most 128 items.');
  }
  const seenActionIds = new Set();
  for (const act of customActions) {
    if (!act || typeof act !== 'object') throw new Error('Action entry must be an object.');
    const id = String(act.id || '').trim().toLowerCase();
    if (seenActionIds.has(id)) throw new Error(`Duplicate custom action id '${id}'.`);
    seenActionIds.add(id);
    if (!id || RESERVED_EMOTIONS.has(id)) {
      throw new Error(`Invalid or reserved action id '${act.id}'.`);
    }
    if (!isFiniteIn(act.durationMs, 100, 30_000)) {
      throw new Error(`Action '${id}' durationMs must be within 100..=30000.`);
    }
    if (act.loop === true) {
      if (!Number.isInteger(act.maxCycles) || act.maxCycles < 1 || act.maxCycles > 60) {
        throw new Error(`Action '${id}' with loop=true must specify integer maxCycles within 1..=60.`);
      }
    }
    if (!act.tracks || typeof act.tracks !== 'object' || Array.isArray(act.tracks)) {
      throw new Error(`Action '${id}' tracks must be an object.`);
    }
    const chKeys = Object.keys(act.tracks);
    if (chKeys.length === 0) throw new Error(`Action '${id}' must have at least one track.`);
    for (const ch of chKeys) {
      if (!CHANNELS.has(ch)) throw new Error(`Unknown ActionChannel '${ch}'.`);
      const kfs = act.tracks[ch];
      if (!Array.isArray(kfs) || kfs.length === 0 || kfs.length > 64) {
        throw new Error(`Track '${ch}' must contain 1..=64 keyframes.`);
      }
      for (const kf of kfs) {
        if (!isFiniteIn(kf?.atMs, 0, act.durationMs) || typeof kf?.value !== 'number' || !Number.isFinite(kf.value)) {
          throw new Error(`Invalid keyframe in track '${ch}'.`);
        }
        if (kf.easing !== undefined && !EASINGS.has(kf.easing)) {
          throw new Error(`Invalid easing '${kf.easing}' in track '${ch}'.`);
        }
      }
    }
    if (act.events !== undefined) {
      if (!Array.isArray(act.events) || act.events.length > 32) {
        throw new Error(`Action '${id}' events must be an array <= 32.`);
      }
      for (const ev of act.events) {
        if (!isFiniteIn(ev?.atMs, 0, act.durationMs)) throw new Error(`Invalid event atMs in '${id}'.`);
        if (ev.particle !== undefined && !PARTICLES.has(ev.particle)) throw new Error(`Invalid particle '${ev.particle}'.`);
        if (ev.sound !== undefined && !SOUNDS.has(ev.sound)) throw new Error(`Invalid sound '${ev.sound}'.`);
        if (!ev.particle && !ev.sound) throw new Error(`Event in '${id}' needs particle or sound.`);
      }
    }
  }

  const customAcc = doc.customAccessories ?? [];
  if (!Array.isArray(customAcc) || customAcc.length > 128) {
    throw new Error('customAccessories must be an array of at most 128 items.');
  }
  const customSlots = new Map();
  for (const acc of customAcc) {
    if (!acc || typeof acc !== 'object') throw new Error('Accessory must be an object.');
    const id = String(acc.id || '').trim().toLowerCase();
    if (customSlots.has(id) || BUILTIN_ACC_SLOTS.has(id)) {
      throw new Error(`Duplicate or built-in colliding accessory id '${id}'.`);
    }
    if (!id || !SLOTS.has(acc.slot)) {
      throw new Error(`Invalid accessory id or slot for '${acc.id}'.`);
    }
    if (!Array.isArray(acc.primitives) || acc.primitives.length < 1 || acc.primitives.length > 24) {
      throw new Error(`Accessory '${id}' primitives count must be within 1..=24.`);
    }
    for (const p of acc.primitives) {
      if (!PRIMS.has(p?.kind) || !isValidColor(p?.color)) {
        throw new Error(`Invalid primitive kind or color in '${id}'.`);
      }
      if (!Array.isArray(p.pos) || p.pos.length !== 3 || !p.pos.every((v) => isFiniteIn(v, -2.5, 2.5))) {
        throw new Error(`Invalid primitive pos in '${id}'.`);
      }
      if (!Array.isArray(p.scale) || p.scale.length !== 3 || !p.scale.every((v) => isFiniteIn(v, 0.005, 2.5))) {
        throw new Error(`Invalid primitive scale in '${id}'.`);
      }
    }
    customSlots.set(id, acc.slot);
  }

  if (doc.equippedAccessories !== undefined) {
    const eq = doc.equippedAccessories;
    if (!eq || typeof eq !== 'object' || Array.isArray(eq)) {
      throw new Error('equippedAccessories must be an object.');
    }
    for (const [slot, val] of Object.entries(eq)) {
      if (!SLOTS.has(slot)) throw new Error(`Unknown slot '${slot}'.`);
      if (val === null || val === '' || String(val).toLowerCase() === 'none') continue;
      const aid = String(val).trim().toLowerCase();
      const defSlot = BUILTIN_ACC_SLOTS.get(aid) ?? customSlots.get(aid);
      if (!defSlot) throw new Error(`Unknown accessory '${aid}'.`);
      const compatible = defSlot === slot || (isDeskSlot(defSlot) && isDeskSlot(slot));
      if (!compatible) {
        throw new Error(`Accessory '${aid}' (${defSlot}) cannot be equipped in '${slot}'.`);
      }
    }
    const dl = eq.desk_left ? String(eq.desk_left).trim().toLowerCase() : '';
    const dr = eq.desk_right ? String(eq.desk_right).trim().toLowerCase() : '';
    if (dl && dl !== 'none' && dl === dr) {
      throw new Error(`Desk prop '${dl}' cannot occupy both desk_left and desk_right simultaneously.`);
    }
  }

  if (doc.keyRotations !== undefined) {
    if (!Array.isArray(doc.keyRotations)) throw new Error('keyRotations must be an array.');
    for (const kr of doc.keyRotations) {
      if (kr?.r !== undefined && kr.r !== 0) {
        if (!isFiniteIn(kr.r, -75, 75)) {
          throw new Error(`Key '${kr?.id}' rotation r must be within -75..=75.`);
        }
        if (typeof kr.rx !== 'number' || !Number.isFinite(kr.rx) || typeof kr.ry !== 'number' || !Number.isFinite(kr.ry)) {
          throw new Error(`Key '${kr?.id}' with non-zero r=${kr.r} must explicitly provide finite rx and ry.`);
        }
      }
    }
  }

  return {
    ok: true,
    customActionCount: customActions.length,
    customAccessoryCount: customAcc.length,
  };
}

function main() {
  const args = process.argv.slice(2);
  let buf;
  if (args[0] === '--stdin') {
    buf = fs.readFileSync(0);
  } else if (args[0] && !args[0].startsWith('-')) {
    if (!fs.existsSync(args[0])) {
      process.stderr.write(`File not found: ${args[0]}\n`);
      process.exit(2);
    }
    buf = fs.readFileSync(args[0]);
  } else {
    process.stderr.write('Usage: validate-studio-pack.mjs <pack.json | --stdin>\n');
    process.exit(2);
  }

  if (buf.byteLength > MAX_STUDIO_PACK_BYTES) {
    process.stderr.write(
      `Payload Too Large: ${buf.byteLength} bytes exceeds limit ${MAX_STUDIO_PACK_BYTES}\n`,
    );
    process.exit(2);
  }

  let parsed;
  try {
    parsed = JSON.parse(buf.toString('utf8'));
  } catch (err) {
    process.stderr.write(`Invalid JSON: ${err.message}\n`);
    process.exit(1);
  }

  try {
    const summary = validatePackObject(parsed);
    process.stdout.write(`${JSON.stringify(summary)}\n`);
    process.exit(0);
  } catch (err) {
    process.stderr.write(`Validation error: ${err.message}\n`);
    process.exit(1);
  }
}

main();
