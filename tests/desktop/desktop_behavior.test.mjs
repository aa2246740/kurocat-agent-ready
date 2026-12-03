import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { isOpaqueSessionId, resolveDisplayLabel } from '../../src/agentCompanionLabel.ts';
import {
  computeBodySpotTransform,
  computeDesktop2DViewportTransform,
} from '../../src/cat2dMath.ts';
import {
  DEFAULT_BUILTIN_CATS,
  isLightColor,
  resolveCatContour,
  resolveCustomSkin,
} from '../../src/catSkins.ts';
import {
  buildNameTagConfigForCat,
  isChineseTagLocale,
  normalizeNameTagMaterial,
  sanitizeTagName,
} from '../../src/catNameTag.ts';
import { MACBOOK_LAYOUT } from '../../src/macbookLayout.ts';
import { applyPetInteraction } from '../../src/petInteraction.ts';
import { loadHandoverImage, revokeObjectUrlSafe } from '../../src/handoverLite/imageLoader.ts';
import { prepareCastResident } from '../../src/handoverLite/castResident.js';
import { prepareCastGuest } from '../../src/handoverLite/castGuest.js';
import { getCanvasPoolSize, releaseCanvasPool } from '../../src/handoverLite/canvasPool.js';
import {
  createEarVerletState,
  getArchetypeAnatomy,
  SPECIES_ARCHETYPES,
  stepEarVerletSpring,
  validateEarSpring,
} from '../../src/studio/characterArchetypes.ts';
import {
  selectSpriteFrame,
  validateSpritePack,
} from '../../src/studio/spritePackRenderer.ts';
import {
  ActionTimelinePlayer,
  BUILTIN_ACTION_PRESETS,
  validateCustomAction,
} from '../../src/studio/actionTimeline.ts';
import {
  BUILTIN_ACCESSORIES,
  emptyEquippedAccessories,
  equipAccessoryInSlot,
  resolveAccessoryAnchor3D,
  validateAccessoryDef,
} from '../../src/studio/accessories.ts';
import {
  DuoInteractionController,
  shouldUseLegacyCastHandover,
} from '../../src/studio/duoInteraction.ts';
import {
  KEYBOARD_LAYOUTS,
  validateKeyboardLayoutDef,
  validateKeySpecRotation,
} from '../../src/keyboardLayout.ts';
import {
  KeyboardVfxEngine,
  MAX_RIPPLE_WAVES,
  MAX_VFX_PARTICLES,
} from '../../src/studio/keyboardStudio.ts';
import {
  NAIWA_ACCESSORIES,
  NAIWA_ACTION_PRESETS,
  NAIWA_KEYBOARD_THEMES,
  NAIWA_SKINS,
  buildNaiwaStudioPack,
} from '../../src/studio/naiwaEdition.ts';
import {
  resolveActionCatalog,
} from '../../src/studio/actionTimeline.ts';
import {
  resolveAccessoryCatalog,
} from '../../src/studio/accessories.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

export async function test_opaque_hyphenated_session_ids() {
  const labelFor = (session, source) =>
    resolveDisplayLabel(session, source, (session || source || 'AI').trim() || 'AI');

  assert.equal(isOpaqueSessionId('sess_814b715b-056c-4548-95b8-7a8442952a48'), true);
  assert.equal(labelFor('sess_814b715b-056c-4548-95b8-7a8442952a48', 'ZCode'), 'ZCode');
  assert.equal(labelFor('turn_33270549-0fbd-4bbb-8e68-aee790c4b03d', 'ZCode'), 'ZCode');
  assert.equal(labelFor('thread-1A2B3C4D-5E6F-7089-90AB-CDEF01234567', 'Claude'), 'Claude');
  assert.equal(isOpaqueSessionId('worker-1'), false);
  assert.equal(labelFor('worker-1', 'ZCode'), 'worker-1');
  assert.equal(labelFor('', ''), 'AI');
}

export async function test_viewport_2d_scale_invariance_and_spots() {
  const logicalWidth = 420;
  const logicalHeight = 440;
  const renderScale = 0.6;
  const stageCssW = Math.round(logicalWidth * renderScale);

  for (const dpr of [1.0, 1.5, 2.0]) {
    const cw = Math.round(stageCssW * dpr);
    const ch = Math.round(Math.round(logicalHeight * renderScale) * dpr);
    const xf = computeDesktop2DViewportTransform({
      canvasWidth: cw,
      canvasHeight: ch,
      stageCssWidth: stageCssW,
      logicalWidth,
      logicalHeight,
      renderScale,
    });
    assert.ok(Math.abs(xf.uniformScale - renderScale * dpr) < 1e-6);
  }

  const sampleSpine = (t) => ({ x: 210, y: 295 - 90 * t });
  const spotXf = computeBodySpotTransform({
    spotX: 0,
    spotY: 0.2,
    spotRy: 16,
    catHeight: 90,
    purrShift: 0,
    bellySwell: 1.0,
    sampleSpine,
  });
  assert.ok(Math.abs(spotXf.cx - 210) < 1e-4);
  assert.ok(Number.isFinite(spotXf.cy));
}

export async function test_handover_safari_compat_and_canvas_pool() {
  const handoverDir = path.join(repoRoot, 'src', 'handoverLite');
  const files = fs
    .readdirSync(handoverDir)
    .filter((name) => /\.(js|ts)$/.test(name) && !name.endsWith('.d.ts'))
    .map((name) => path.join(handoverDir, name));
  files.push(path.join(repoRoot, 'src', 'siameseHandover.ts'));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\bObject\.hasOwn\s*\(/.test(src), false, `Object.hasOwn in ${file}`);
  }

  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        const canvas = {
          width: 1,
          height: 1,
          getContext() {
            return {
              canvas,
              globalCompositeOperation: 'source-over',
              globalAlpha: 1,
              fillStyle: '#000',
              save() {},
              restore() {},
              translate() {},
              rotate() {},
              scale() {},
              setTransform() {},
              beginPath() {},
              closePath() {},
              rect() {},
              clip() {},
              fill() {},
              fillRect() {},
              clearRect() {},
              drawImage() {},
              createRadialGradient() {
                return { addColorStop() {} };
              },
              createImageData(w, h) {
                return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
              },
              getImageData() {
                const err = new Error('The operation is insecure.');
                err.name = 'SecurityError';
                throw err;
              },
              putImageData() {},
            };
          },
        };
        return canvas;
      },
    };
    revokeObjectUrlSafe(null);
    assert.equal(typeof loadHandoverImage, 'function');
    assert.equal(typeof prepareCastResident, 'function');
    assert.equal(typeof prepareCastGuest, 'function');
    releaseCanvasPool();
    assert.equal(getCanvasPoolSize(), 0);
  } finally {
    globalThis.document = prevDoc;
  }
}

export async function test_custom_skin_contour_and_hex_luminance() {
  assert.equal(DEFAULT_BUILTIN_CATS.length >= 3, true);
  assert.equal(isLightColor('#fbf9f3'), true);
  assert.equal(isLightColor('#141314'), false);

  const contour = resolveCatContour({
    faceShape: 'square',
    headWidth: 9.9,
    earScale: 0.1,
    bodyChubbiness: 2.0,
  });
  assert.equal(contour.faceShape, 'square');
  assert.equal(contour.headWidth, 1.32);
  assert.equal(contour.earScale, 0.55);
  assert.equal(contour.bodyChubbiness, 1.25);

  const ragdoll = resolveCustomSkin({
    id: 'snow',
    name: 'Snow',
    furColor: '#faf8f2',
    eyeColorTop: '#2c5594',
  });
  assert.equal(ragdoll.isDarkBase, false);
  assert.equal(ragdoll.outlineColor, '#524840');
}

export async function test_cat_name_tag_locale_and_truncation() {
  assert.equal(sanitizeTagName('  小黑猫   Kuro12345  '), '小黑猫 Kuro');
  assert.equal(sanitizeTagName('🐱🐾🌸🍊🐄🤎🐳✨EXTRA'), '🐱🐾🌸🍊🐄🤎🐳✨');
  assert.equal(normalizeNameTagMaterial('GOLD'), 'gold');
  assert.equal(normalizeNameTagMaterial('unknown-metal'), 'silver');
  assert.equal(isChineseTagLocale('zh-CN'), true);
  assert.equal(isChineseTagLocale('en-US'), false);

  const dafeiyuCfg = buildNameTagConfigForCat({
    catId: 'dafeiyu',
    collarColor: 'red',
    catNameTags: {},
    locale: 'zh-CN',
  });
  assert.equal(dafeiyuCfg.enabled, false);
  assert.equal(dafeiyuCfg.collarEnabled, false);

  const ragdollCfg = buildNameTagConfigForCat({
    catId: 'ragdoll',
    collarColor: 'blue',
    catNameTags: {},
    locale: 'zh-CN',
  });
  assert.equal(ragdollCfg.enabled, true);
  assert.equal(ragdollCfg.name, '朵朵');
  assert.equal(ragdollCfg.strap, 'blue');
}

export async function test_macbook_keyboard_layout_geometry() {
  assert.equal(MACBOOK_LAYOUT.id, 'macbook');
  assert.ok(MACBOOK_LAYOUT.totalUnits >= 14);
  assert.ok(MACBOOK_LAYOUT.keys.some((k) => k.id === 'space' && k.vkCodes.includes(0x20)));
  assert.ok(MACBOOK_LAYOUT.keys.some((k) => k.vkCodes.includes(0x1b)));
}

export async function test_pet_interaction_3d_and_2d_dispatch() {
  const calls = [];
  const target = {
    triggerHappyDemo(d) { calls.push(['happy', d]); },
    triggerCrossDemo() { calls.push(['angry']); },
    triggerBoopDemo() { calls.push(['boop']); },
    triggerChinScratchDemo(d) { calls.push(['chin', d]); },
    triggerDizzyDemo(d) { calls.push(['dizzy', d]); },
    triggerSleepDemo() { calls.push(['sleep']); },
    triggerCuriousDemo(d) { calls.push(['curious', d]); },
    triggerWakeDemo() { calls.push(['wake']); },
    applyRemotePet(z, x) { calls.push(['pet', z, x]); },
    applyRemoteTap(z) { calls.push(['tap', z]); },
    setDragging(a, vx) { calls.push(['drag', a, vx]); },
    updateDragVelocity(vx, vy) { calls.push(['vel', vx, vy]); },
  };
  applyPetInteraction(target, true, { kind: 'emotion', emotion: 'happy', durationMs: 2500 });
  applyPetInteraction(target, false, { kind: 'emotion', emotion: 'happy', durationMs: 2500 });
  assert.deepEqual(calls, [
    ['happy', 2.5],
    ['happy', 2500],
  ]);
}

export async function test_rgb_skin_luminance_and_channel_bounds() {
  assert.equal(isLightColor('rgb(18, 20, 24)'), false);
  assert.equal(isLightColor('rgba(248, 246, 240, 0.95)'), true);
  assert.equal(isLightColor('rgb(300, 300, 300)'), false);
  assert.equal(isLightColor('rgba(250, 250, 250, 1.5)'), false);
  assert.equal(isLightColor('rgb(-5, 20, 30)'), false);

  const darkRgb = resolveCustomSkin({
    id: 'obsidian-rgb',
    name: 'Obsidian RGB',
    furColor: 'rgb(18, 20, 24)',
    eyeColorTop: '#d4f044',
  });
  assert.equal(darkRgb.furColor, 'rgb(18, 20, 24)');
  assert.equal(darkRgb.isDarkBase, true);
  assert.equal(darkRgb.outlineColor, null);

  const lightRgba = resolveCustomSkin({
    id: 'cream-rgba',
    name: 'Cream RGBA',
    furColor: 'rgba(248, 246, 240, 1)',
    eyeColorTop: '#2c5594',
  });
  assert.equal(lightRgba.isDarkBase, false);
  assert.equal(lightRgba.outlineColor, '#524840');

  const outOfBounds = resolveCustomSkin({
    id: 'bad-rgb',
    name: 'Bad RGB',
    furColor: 'rgb(300, 10, 20)',
    eyeColorTop: '#5a94d6',
  });
  assert.equal(outOfBounds.furColor, '#f2a452');
}


export async function test_studio_five_capabilities_and_bounds() {
  // 1) Character Archetypes + EarSpring head-space decoupling + SpritePack frame selection
  assert.equal(SPECIES_ARCHETYPES.length, 7);
  const bunnySpec = getArchetypeAnatomy('bunny');
  assert.equal(bunnySpec.earShape, 'tall');
  assert.ok(bunnySpec.earScale > 1.3);
  const bunnySkin = resolveCustomSkin({
    id: 'miffy-bunny',
    name: 'Miffy',
    furColor: '#ffffff',
    eyeColorTop: '#1e293b',
    speciesArchetype: 'bunny',
  });
  assert.equal(bunnySkin.speciesArchetype, 'bunny');
  assert.equal(bunnySkin.contour.earShape, 'tall');
  assert.equal(bunnySkin.earSpring.center, 'head');

  assert.equal(validateEarSpring({ stiffness: 2.0, dragForce: 1.2, gravityPower: 0.2, center: 'head' }).ok, false);
  assert.equal(validateEarSpring({ stiffness: 2.0, dragForce: 0.5, gravityPower: 0.2, center: 'head' }).ok, true);

  // Jumping whole pet vertically with center='head' must NOT whip ears when head rotation is 0
  const verletHead = createEarVerletState();
  stepEarVerletSpring(verletHead, { x: 0, y: 0 }, 0, { stiffness: 2.0, dragForce: 0.45, gravityPower: 0, center: 'head' }, 0.016, 1);
  const jumpAngle = stepEarVerletSpring(verletHead, { x: 0, y: 1.5 }, 0, { stiffness: 2.0, dragForce: 0.45, gravityPower: 0, center: 'head' }, 0.016, 1);
  assert.equal(Math.abs(jumpAngle) < 1e-6, true);

  const validPack = validateSpritePack({
    idle: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    bothPaws: 'assets/custom/both.png',
  });
  assert.equal(validPack.ok, true);
  assert.equal(validateSpritePack({ idle: 'javascript:alert(1)' }).ok, false);
  assert.equal(
    selectSpriteFrame(validPack.value, { leftDown: true, rightDown: true, blinking: false, happy: false, sleeping: false }).key,
    'bothPaws',
  );

  // 2) Declarative Action Timelines: 6 built-in presets, loop maxCycles guard, pure dt player
  assert.equal(BUILTIN_ACTION_PRESETS.length, 6);
  assert.equal(
    validateCustomAction({
      id: 'bad-loop',
      name: 'Bad Loop',
      durationMs: 500,
      loop: true,
      tracks: { bodyPosY: [{ atMs: 0, value: 0.2 }] },
    }).ok,
    false,
  );
  const customActCheck = validateCustomAction({
    id: 'hop-twice',
    name: 'Hop Twice',
    durationMs: 400,
    loop: true,
    maxCycles: 2,
    tracks: {
      bodyPosY: [
        { atMs: 0, value: 0 },
        { atMs: 200, value: 5.0, easing: 'easeOut' }, // clamped to 1.10
        { atMs: 400, value: 0 },
      ],
    },
    events: [{ atMs: 200, particle: 'sparkle', sound: 'chirp' }],
  });
  assert.equal(customActCheck.ok, true);
  const player = new ActionTimelinePlayer();
  assert.equal(player.trigger(customActCheck.value), true);
  const mid = player.step(0.2);
  assert.equal(mid.active, true);
  assert.ok(Math.abs(mid.pose.bodyPosY - 1.10) < 1e-6);
  assert.equal(mid.firedEvents.length, 1);
  player.step(0.2);
  player.step(0.2);
  const end = player.step(0.25);
  assert.equal(end.active, false);

  // 3) Slot-Exclusive Accessories & Desk Props: >=19 presets, <=24 primitives, desk anchor separation
  assert.equal(BUILTIN_ACCESSORIES.length >= 19, true);
  assert.equal(resolveAccessoryAnchor3D('head_top', 'bunny').deskBound, false);
  assert.equal(resolveAccessoryAnchor3D('desk_left', 'bunny').deskBound, true);
  let equipped = emptyEquippedAccessories();
  const eqHat = equipAccessoryInSlot(equipped, 'head_top', 'top-hat');
  assert.equal(eqHat.ok, true);
  equipped = eqHat.value;
  const eqWizard = equipAccessoryInSlot(equipped, 'head_top', 'wizard-hat');
  assert.equal(eqWizard.ok, true);
  assert.equal(eqWizard.value.head_top, 'wizard-hat');
  assert.equal(equipAccessoryInSlot(equipped, 'head_top', 'coffee-mug').ok, false);
  assert.equal(
    validateAccessoryDef({
      id: 'over-budget',
      name: 'Over',
      slot: 'head_top',
      primitives: Array.from({ length: 25 }, () => ({
        kind: 'sphere',
        color: '#ffffff',
        pos: [0, 0, 0],
        scale: [0.1, 0.1, 0.1],
      })),
    }).ok,
    false,
  );

  // 4) Universal Procedural Duo Interactions: legacy CastHandover preserved for 2 built-in 3D cats; universal duo for custom/non-cat/2D
  const blackBuiltin = { id: 'black', name: '黑猫', builtin: true, furColor: '#141314', eyeColorTop: '#d4f044' };
  const ragdollBuiltin = { id: 'ragdoll', name: '布偶', builtin: true, furColor: '#fbf9f3', eyeColorTop: '#2c5594' };
  assert.equal(
    shouldUseLegacyCastHandover({ is3D: true, matchesCastView: true, prevSkin: blackBuiltin, nextSkin: ragdollBuiltin }),
    true,
  );
  assert.equal(
    shouldUseLegacyCastHandover({ is3D: true, matchesCastView: true, prevSkin: blackBuiltin, nextSkin: { ...ragdollBuiltin, builtin: false, id: 'miffy', speciesArchetype: 'bunny' } }),
    false,
  );
  assert.equal(
    shouldUseLegacyCastHandover({ is3D: false, matchesCastView: true, prevSkin: blackBuiltin, nextSkin: ragdollBuiltin }),
    false,
  );
  const duo = new DuoInteractionController();
  duo.startInteraction({ mode: 'confrontation', partnerSkin: bunnySkin, swapOnComplete: true, durationMs: 1000 });
  const f1 = duo.step(0.1);
  assert.equal(f1.phase, 'approach');
  duo.step(0.1);
  duo.step(0.1);
  const f2 = duo.step(0.1); // 0.4s -> climax
  assert.equal(f2.phase, 'climax');
  assert.equal(f2.firedSound, 'yowl');
  let finalSwap = null;
  for (let i = 0; i < 8; i++) {
    const fi = duo.step(0.1);
    if (fi.completedSwapToSkin) finalSwap = fi.completedSwapToSkin;
  }
  assert.equal(finalSwap?.id, 'miffy-bunny');

  // 5) Parametric Keyboard Modeling (split-ergo, compact-40, r != 0 requires rx/ry) & bounded VFX pools
  assert.equal(validateKeyboardLayoutDef(KEYBOARD_LAYOUTS['split-ergo']).ok, true);
  assert.equal(validateKeyboardLayoutDef(KEYBOARD_LAYOUTS['compact-40']).ok, true);
  assert.equal(validateKeySpecRotation({ id: 'bad_rot', r: 15 }).ok, false);
  assert.equal(validateKeySpecRotation({ id: 'good_rot', r: 15, rx: 4.0, ry: 3.5 }).ok, true);

  const vfx = new KeyboardVfxEngine();
  for (let i = 0; i < 30; i++) {
    vfx.triggerKeyPress('ripple-shockwave', 'space', 0, 0, 0.5);
    vfx.triggerKeyPress('sparkle-burst', 'space', 0, 0, 0.5, 16);
  }
  assert.equal(vfx.getActiveRippleCount() <= MAX_RIPPLE_WAVES, true);
  assert.equal(vfx.getActiveParticleCount() <= MAX_VFX_PARTICLES, true);
  vfx.triggerKeyPress('combo-heatmap', 'a', 0, 0);
  const h0 = vfx.getKeyHeat('a');
  for (let i = 0; i < 9; i++) vfx.step(0.2, 1.8);
  const h1 = vfx.getKeyHeat('a');
  assert.ok(Math.abs(h1 - h0 * Math.exp(-1)) < 1e-4);
}


export async function test_action_timeline_rejects_duplicate_keyframe_timestamps() {
  const dup = validateCustomAction({
    id: 'dup-kf',
    name: 'Dup',
    durationMs: 600,
    tracks: {
      headRotX: [
        { atMs: 0, value: 0 },
        { atMs: 250, value: 0.2 },
        { atMs: 250, value: -0.2 },
      ],
    },
  });
  assert.equal(dup.ok, false);

  const underscoreOnly = validateCustomAction({
    id: '___',
    name: 'Bad Id',
    durationMs: 600,
    tracks: { headRotX: [{ atMs: 0, value: 0.1 }] },
  });
  assert.equal(underscoreOnly.ok, false);
}


export async function test_naiwa_edition_skins_actions_props_and_pack() {
  assert.equal(NAIWA_SKINS.length, 5);
  const classic = resolveCustomSkin(NAIWA_SKINS[0]);
  assert.equal(classic.id, 'naiwa-classic');
  assert.equal(classic.speciesArchetype, 'frog');
  assert.equal(classic.earSpring.center, 'head');
  assert.equal(classic.contour.faceShape, 'wide');

  const mini = resolveCustomSkin(NAIWA_SKINS[1]);
  assert.equal(mini.id, 'mini-naiwa');
  assert.equal(mini.speciesArchetype, 'frog');
  assert.equal(mini.contour.mouthShape, 'blep');

  const milkFrog = resolveCustomSkin(NAIWA_SKINS[2]);
  assert.equal(milkFrog.id, 'milk-frog');
  assert.equal(milkFrog.pawColor, '#38bdf8');
  assert.equal(milkFrog.contour.pupilShape, 'star');
  assert.ok(milkFrog.spots.length > 0 && milkFrog.spots.length <= 16);

  const sprout = resolveCustomSkin(NAIWA_SKINS[4]);
  assert.equal(sprout.id, 'sprout-pond-naiwa');
  assert.equal(sprout.speciesArchetype, 'frog');

  const art2d = resolveCustomSkin(NAIWA_SKINS[3]);
  assert.equal(art2d.id, 'naiwa-art-2d');
  assert.ok(art2d.spritePack !== null);
  assert.equal(
    selectSpriteFrame(art2d.spritePack, { leftDown: false, rightDown: false, blinking: false, happy: true, sleeping: false }).key,
    'happy',
  );

  // Naiwa soul actions validate cleanly and evaluate via pure dt ActionTimelinePlayer
  assert.equal(NAIWA_ACTION_PRESETS.length, 4);
  const actCatalog = resolveActionCatalog(NAIWA_ACTION_PRESETS);
  assert.equal(actCatalog.has('naiwa-belly-laugh'), true);
  assert.equal(actCatalog.has('naiwa-deadpan-stare'), true);
  assert.equal(actCatalog.has('naiwa-dizzy-spin'), true);
  assert.equal(actCatalog.has('naiwa-campus-standee'), true);

  const player = new ActionTimelinePlayer();
  assert.equal(player.trigger(actCatalog.get('naiwa-belly-laugh')), true);
  const laughStep = player.step(0.16);
  assert.equal(laughStep.active, true);
  assert.ok(laughStep.pose.bodyPosY > 0.20);
  assert.ok(laughStep.pose.headRotX < -0.20);
  const starePlayer = new ActionTimelinePlayer();
  assert.equal(starePlayer.trigger(actCatalog.get('naiwa-deadpan-stare')), true);
  const stareStep = starePlayer.step(0.40);
  assert.ok(stareStep.pose.eyeSquint > 0.50);

  // Naiwa accessories & desk props validate <= 24 primitives & slot exclusivity
  assert.equal(NAIWA_ACCESSORIES.length, 6);
  const accCatalog = resolveAccessoryCatalog(NAIWA_ACCESSORIES);
  let eq = emptyEquippedAccessories();
  for (const [slot, id] of [
    ['head_top', 'naiwa-beret-gold'],
    ['eyes', 'naiwa-goggle-shades'],
    ['neck', 'naiwa-sea-salt-bib'],
    ['desk_left', 'naiwa-lemon-tea'],
    ['desk_right', 'naiwa-sea-salt-cap'],
  ]) {
    const res = equipAccessoryInSlot(eq, slot, id, accCatalog);
    assert.equal(res.ok, true);
    eq = res.value;
  }
  assert.equal(eq.desk_left, 'naiwa-lemon-tea');
  assert.equal(eq.desk_right, 'naiwa-sea-salt-cap');

  // Naiwa Duo theater between Big Naiwa and Mini Naiwa / Milk Frog
  const duo = new DuoInteractionController();
  duo.startInteraction({ mode: 'high-five', partnerSkin: NAIWA_SKINS[1], durationMs: 1200 });
  for (let i = 0; i < 5; i++) duo.step(0.1);
  const hiFive = duo.step(0.1);
  assert.equal(hiFive.phase, 'climax');
  assert.ok(hiFive.residentJumpW > 0.15 && hiFive.partnerJumpW > 0.15);

  // Naiwa keyboard themes & checked-in naiwa-studio-pack.json budget <= 65536 bytes
  assert.ok('naiwa-avocado-pudding' in NAIWA_KEYBOARD_THEMES);
  assert.ok('milk-frog-glacier' in NAIWA_KEYBOARD_THEMES);
  assert.ok('naiwa-cyber-ergo' in NAIWA_KEYBOARD_THEMES);
  const pack = buildNaiwaStudioPack();
  assert.equal(pack.customActions.length, 4);
  assert.equal(pack.customAccessories.length, 6);
  const packFile = path.join(repoRoot, 'naiwa-studio-pack.json');
  const rawBytes = fs.readFileSync(packFile);
  assert.ok(rawBytes.byteLength > 200 && rawBytes.byteLength <= 65_536);
}


async function test_v2_two_bone_ik_and_spring_rig() {
  const { solveTwoBoneIK, SpringScalar, matchHumanoidBoneRole } = await import('../../src/studio/ikRigSolver.ts');
  const { evalWarpDeformer, evalRotationDeformer } = await import('../../src/studio/live2dMeshRig.ts');

  const ik = solveTwoBoneIK({
    shoulder: { x: -0.285, y: 1.40, z: 0.015 },
    target: { x: -0.18, y: 0.95, z: 0.48 },
    pole: { x: -0.66, y: 1.20, z: -0.02 },
    upperLen: 0.33,
    lowerLen: 0.33,
  });
  const d1 = Math.hypot(ik.elbow.x - ik.shoulder.x, ik.elbow.y - ik.shoulder.y, ik.elbow.z - ik.shoulder.z);
  const d2 = Math.hypot(ik.wrist.x - ik.elbow.x, ik.wrist.y - ik.elbow.y, ik.wrist.z - ik.elbow.z);
  assert.ok(Math.abs(d1 - 0.33) < 1e-4);
  assert.ok(Math.abs(d2 - 0.33) < 1e-4);
  assert.equal(ik.clamped, false);

  const sp = new SpringScalar(0, 200, 14);
  sp.impulse(2.0);
  sp.step(1 / 60);
  assert.ok(sp.value > 0);
  for (let i = 0; i < 240; i++) sp.step(1 / 60);
  assert.ok(Math.abs(sp.value) < 1e-3);

  assert.equal(matchHumanoidBoneRole('J_Bip_L_Hand'), 'leftHand');
  const rotPt = evalRotationDeformer({ x: 1, y: 0 }, { x: 0, y: 0 }, Math.PI / 3);
  assert.ok(Math.abs(Math.hypot(rotPt.x, rotPt.y) - 1.0) < 1e-6);
  const warped = evalWarpDeformer(0.5, 0.25, { angleX: 0.5, angleY: -0.25, breathe: 0.4, jiggleY: 0.1 });
  assert.ok(warped.x > 0.5 && warped.y < 0.25);
}

async function test_v3_ansi_65_space_bottom_and_combo_fever() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const src = fs.readFileSync(path.join(repoRoot, 'src/studio/naiwaV3Stage.ts'), 'utf8');
  assert.match(src, /id:\s*'ESC'.*row:\s*0/);
  assert.match(src, /id:\s*'SPACE'.*row:\s*4,\s*uStart:\s*3\.75,\s*uWidth:\s*6\.25/);
  assert.match(src, /BezierFrogArmTube/);

  const { ComboFeverController, COMBO_FEVER_CONFIG } = await import('../../src/studio/comboFeverVfx.ts');
  const ctrl = new ComboFeverController();
  assert.equal(ctrl.tier, 0);
  // 旧阈值 25 连击不应提前触发限界突破（LV.3）
  for (let i = 0; i < 18; i++) { ctrl.recordKeyHit('F', { x: -0.2, y: 0.08, z: 0.85 }); ctrl.step(1 / 60); }
  assert.equal(ctrl.tier, 1);
  for (let i = 0; i < 7; i++) { ctrl.recordKeyHit('F', { x: -0.2, y: 0.08, z: 0.85 }); ctrl.step(1 / 60); }
  assert.ok(ctrl.tier < 3, '25 hits must no longer trigger LV.3 limit-break');
  for (let i = 0; i < 20; i++) { ctrl.recordKeyHit('J', { x: 0.2, y: 0.08, z: 0.85 }); ctrl.step(1 / 60); }
  assert.equal(ctrl.tier, 2);
  for (let i = 0; i < COMBO_FEVER_CONFIG.maxHits - 45; i++) { ctrl.recordKeyHit('K', { x: 0.3, y: 0.08, z: 0.85 }); ctrl.step(1 / 60); }
  assert.equal(ctrl.tier, 3);
  assert.equal(ctrl.energy, 1);
  for (let i = 0; i < 300; i++) ctrl.step(1 / 30);
  assert.equal(ctrl.tier, 0);
  assert.equal(ctrl.combo, 0);
}


async function test_v4_pet_facing_keyboard_and_multi_key_chord_limbs() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const stageSrc = fs.readFileSync(path.join(repoRoot, 'src/studio/naiwaV3Stage.ts'), 'utf8');
  const {
    solveChordLimbAssignment,
    evalCrossLeggedFootBezier,
    computeAnsi65KeyWorldHitPos,
  } = await import('../../src/studio/chordLimbAllocator.ts');
  const { ComboFeverController } = await import('../../src/studio/comboFeverVfx.ts');

  // Invariant 1: Default keyboard orientation MUST be 'cat' (facing Naiwa) so SPACEBAR sits closest to Naiwa (z_space < z_esc)!
  assert.match(stageSrc, /kbOrientation:\s*'user'\s*\|\s*'cat'\s*=\s*'cat'/);
  const spacePos = computeAnsi65KeyWorldHitPos(4, 3.75, 6.25, 'cat');
  const escPos = computeAnsi65KeyWorldHitPos(0, 0, 1, 'cat');
  const wPos = computeAnsi65KeyWorldHitPos(1, 2.5, 1, 'cat');
  const enterPos = computeAnsi65KeyWorldHitPos(2, 12.75, 2.25, 'cat');
  assert.ok(spacePos.z < escPos.z - 0.35, `Expected space.z (${spacePos.z}) < esc.z (${escPos.z})`);
  assert.ok(wPos.x > 0.25, 'WASD must sit on +X (Naiwa left hand)');
  assert.ok(enterPos.x < -0.25, 'Enter must sit on -X (Naiwa right hand)');

  // Verify authentic 16U ANSI 65% inverted-T arrow cluster: Up (row 3, col 14) sits DIRECTLY above Down (row 4, col 14)!
  const upPos = computeAnsi65KeyWorldHitPos(3, 14, 1, 'cat');
  const leftPos = computeAnsi65KeyWorldHitPos(4, 13, 1, 'cat');
  const downPos = computeAnsi65KeyWorldHitPos(4, 14, 1, 'cat');
  const rightPos = computeAnsi65KeyWorldHitPos(4, 15, 1, 'cat');
  assert.ok(Math.abs(upPos.x - downPos.x) < 1e-6, `Expected Up arrow aligned with Down arrow, got up.x=${upPos.x}, down.x=${downPos.x}`);
  assert.ok(leftPos.x > downPos.x && downPos.x > rightPos.x, `Expected Left > Down > Right along +X (Naiwa POV), got L=${leftPos.x}, D=${downPos.x}, R=${rightPos.x}`);
  assert.ok(downPos.z < upPos.z - 0.08, `Expected Down arrow closer to Naiwa than Up arrow, got down.z=${downPos.z}, up.z=${upPos.z}`);

  // Invariant 2: 0 -> 2 -> 3 -> 4 -> 5 -> 6 simultaneous key chord posture & zero-crossing limb allocation!
  assert.equal(solveChordLimbAssignment([]).bindings.length, 0);

  // 2 simultaneous keys -> 2 hands, 0 feet (legs stay cross-legged)
  const r2 = solveChordLimbAssignment([
    { id: 'W', label: 'W', ...wPos, pressedAt: 1 },
    { id: 'SPACE', label: 'Space', ...spacePos, pressedAt: 2 },
  ]);
  assert.equal(r2.activeHandCount, 2);
  assert.equal(r2.activeFootCount, 0);
  assert.equal(r2.tongueActive, false);

  // 3 simultaneous keys (`CTRL + LSHIFT + K`) -> 2 hands + 1 uncrossed webbed frog foot (`leftFoot` on +X CTRL)!
  const ctrlPos = computeAnsi65KeyWorldHitPos(4, 0, 1.25, 'cat');
  const lshiftPos = computeAnsi65KeyWorldHitPos(3, 0, 2.25, 'cat');
  const kPos = computeAnsi65KeyWorldHitPos(2, 8.75, 1, 'cat');
  const r3 = solveChordLimbAssignment([
    { id: 'CTRL', label: 'Ctrl', ...ctrlPos, pressedAt: 1, isModifier: true },
    { id: 'LSHIFT', label: 'Shift', ...lshiftPos, pressedAt: 2, isModifier: true },
    { id: 'K', label: 'K', ...kPos, pressedAt: 3 },
  ]);
  assert.equal(r3.activeHandCount, 2);
  assert.equal(r3.activeFootCount, 1);
  assert.equal(r3.tongueActive, false);
  assert.equal(r3.byEffector.leftFoot?.id, 'CTRL');
  assert.equal(r3.byEffector.leftHand?.id, 'LSHIFT');
  assert.equal(r3.byEffector.rightHand?.id, 'K');

  // 4 simultaneous keys (`A + S + J + K`) -> 2 hands + 2 webbed frog feet (手脚并用), zero left/right crossing!
  const aPos = computeAnsi65KeyWorldHitPos(2, 1.75, 1, 'cat');
  const sPos = computeAnsi65KeyWorldHitPos(2, 2.75, 1, 'cat');
  const jPos = computeAnsi65KeyWorldHitPos(2, 7.75, 1, 'cat');
  const r4 = solveChordLimbAssignment([
    { id: 'A', label: 'A', ...aPos, pressedAt: 1 },
    { id: 'S', label: 'S', ...sPos, pressedAt: 2 },
    { id: 'J', label: 'J', ...jPos, pressedAt: 3 },
    { id: 'K', label: 'K', ...kPos, pressedAt: 4 },
  ]);
  assert.equal(r4.activeHandCount, 2);
  assert.equal(r4.activeFootCount, 2);
  assert.equal(r4.tongueActive, false);
  assert.ok(r4.byEffector.rightHand.x <= r4.byEffector.leftHand.x);
  assert.ok(r4.byEffector.rightFoot.x <= r4.byEffector.leftFoot.x);

  // 5 simultaneous keys -> 4 limbs + elastic coral-pink frog tongue (`tongueActive === true`)!
  const pPos = computeAnsi65KeyWorldHitPos(1, 10.5, 1, 'cat');
  const raltPos = computeAnsi65KeyWorldHitPos(4, 10, 1, 'cat');
  const gPos = computeAnsi65KeyWorldHitPos(2, 5.75, 1, 'cat');
  const r5 = solveChordLimbAssignment([
    { id: 'W', label: 'W', ...wPos, pressedAt: 1 },
    { id: 'P', label: 'P', ...pPos, pressedAt: 2 },
    { id: 'SPACE', label: 'Space', ...spacePos, pressedAt: 3 },
    { id: 'RALT', label: 'Alt', ...raltPos, pressedAt: 4, isModifier: true },
    { id: 'G', label: 'G', ...gPos, pressedAt: 5 },
  ]);
  assert.equal(r5.activeHandCount, 2);
  assert.equal(r5.activeFootCount, 2);
  assert.equal(r5.tongueActive, true);

  // 6 simultaneous keys -> 5 physical effectors + 1 shockwave overflow, all 6 pinned in ComboFeverController!
  const r6 = solveChordLimbAssignment([
    ...r5.bindings.map((b, idx) => ({ id: b.keyId, label: b.label, ...b.target, pressedAt: idx })),
    { id: 'ENTER', label: '↵', ...enterPos, pressedAt: 6 },
  ]);
  assert.equal(r6.shockwaveOverflowCount, 1);

  const combo = new ComboFeverController();
  combo.syncHeldKeys(
    r6.bindings.map((b) => ({
      keyId: b.keyId,
      label: b.label,
      worldX: b.target.x,
      worldY: b.target.y,
      worldZ: b.target.z,
      accent: 'normal',
      effector: b.effector,
    }))
  );
  for (let i = 0; i < 45; i++) combo.step(1 / 60);
  assert.equal(combo.popups.length, 6);

  const bezMid = evalCrossLeggedFootBezier({ x: 0.07, y: 0.098, z: 0.44 }, { x: 0.69, y: 0.11, z: 0.61 }, 1, 0.5);
  assert.ok(bezMid.y > 0.16, 'Uncrossing foot trajectory must lift cleanly above keyboard bezel');

  // Verify idle breathing settles so adaptive frame pacing can drop to low-power FPS
  const { NaiwaV3Stage } = await import('../../src/studio/naiwaV3Stage.ts');
  const idleStage = new NaiwaV3Stage({ paletteId: 'naiwa-classic', style: 'soft-sss' });
  idleStage.keyDown('A');
  idleStage.step(1 / 60);
  assert.equal(idleStage.isSettled(), false);
  idleStage.keyUp('A');
  for (let i = 0; i < 120; i++) idleStage.step(1 / 60);
  assert.equal(idleStage.isSettled(), true, 'Naiwa stage must settle after release despite gentle breathing');
  idleStage.dispose();
}

const ALL_TESTS = [
  ['test_opaque_hyphenated_session_ids', test_opaque_hyphenated_session_ids],
  ['test_viewport_2d_scale_invariance_and_spots', test_viewport_2d_scale_invariance_and_spots],
  ['test_handover_safari_compat_and_canvas_pool', test_handover_safari_compat_and_canvas_pool],
  ['test_custom_skin_contour_and_hex_luminance', test_custom_skin_contour_and_hex_luminance],
  ['test_cat_name_tag_locale_and_truncation', test_cat_name_tag_locale_and_truncation],
  ['test_macbook_keyboard_layout_geometry', test_macbook_keyboard_layout_geometry],
  ['test_pet_interaction_3d_and_2d_dispatch', test_pet_interaction_3d_and_2d_dispatch],
  ['test_rgb_skin_luminance_and_channel_bounds', test_rgb_skin_luminance_and_channel_bounds],
  ['test_studio_five_capabilities_and_bounds', test_studio_five_capabilities_and_bounds],
  ['test_action_timeline_rejects_duplicate_keyframe_timestamps', test_action_timeline_rejects_duplicate_keyframe_timestamps],
  ['test_naiwa_edition_skins_actions_props_and_pack', test_naiwa_edition_skins_actions_props_and_pack],
  ['test_v2_two_bone_ik_and_spring_rig', test_v2_two_bone_ik_and_spring_rig],
  ['test_v3_ansi_65_space_bottom_and_combo_fever', test_v3_ansi_65_space_bottom_and_combo_fever],
  ['test_v4_pet_facing_keyboard_and_multi_key_chord_limbs', test_v4_pet_facing_keyboard_and_multi_key_chord_limbs],
];

async function runCli() {
  const args = process.argv.slice(2);
  if (args[0] === '--list') {
    for (const [name] of ALL_TESTS) {
      console.log(name);
    }
    return;
  }
  let selected = ALL_TESTS;
  if (args[0] === '--case') {
    const wanted = args[1] || '';
    selected = ALL_TESTS.filter(([name]) => name === wanted);
  }
  let hasFailure = false;
  for (const [name, fn] of selected) {
    try {
      await fn();
      console.log(JSON.stringify({ name, status: 'PASS' }));
    } catch (err) {
      hasFailure = true;
      const isAssertion =
        err instanceof assert.AssertionError ||
        (err && typeof err === 'object' && err.name === 'AssertionError');
      const msg = String(err && err.message ? err.message : err).replace(/\s+/g, ' ').slice(0, 220);
      console.log(
        JSON.stringify({
          name,
          status: isAssertion ? 'FAIL' : 'ERROR',
          message: msg,
        }),
      );
    }
  }
  if (hasFailure) {
    process.exitCode = 1;
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  await runCli();
}
