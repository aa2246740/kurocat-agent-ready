// KuroCat · Naiwa Edition V2 Showcase & Deterministic 30fps Engine Driver
// Drives:
// - High-precision Analytic SDF + Newton-Projected Naiwa Rig (1:1 IMG_7646 + Milk Frog + Matcha Sprout)
// - VRM 1.0 MToon Cel-Shading + Studio Soft-SSS Subsurface Vinyl Shading
// - Analytical 2-Bone IK Keycap Striking + SpringBone Belly/Head Physics
// - 2.5D Live2D-Style ArtMesh + Warp/Rotation Deformer Dual-Engine Sync

import * as THREE from 'three';
import {
  buildHighCraftDeskStage,
  createSculptedNaiwaRig,
  HighCraftDeskStage,
  SculptedNaiwaRig,
} from './studio/sdfCharacterCompiler.ts';
import { NaiwaLive2DMeshRenderer } from './studio/live2dMeshRig.ts';

export type V2SceneId =
  | 'scene1_img7646_sculpt'
  | 'scene2_mtoon_expressions'
  | 'scene3_ik_typing'
  | 'scene4_anime_duo'
  | 'scene5_dual_engine';

declare global {
  interface Window {
    __showcaseReady?: boolean;
    __stepShowcase?: (sceneId: V2SceneId, frameIdx: number, dt?: number) => void;
  }
}

const rootEl = document.getElementById('showcase-root') as HTMLDivElement;
const canvas3d = document.getElementById('canvas-3d') as HTMLCanvasElement;
const canvas2d = document.getElementById('canvas-2d') as HTMLCanvasElement;
const ctx2d = canvas2d.getContext('2d')!;

const titleEl = document.getElementById('hud-scene-title') as HTMLSpanElement;
const teleEl = document.getElementById('hud-telemetry') as HTMLDivElement;
const chipShaderEl = document.getElementById('chip-shader') as HTMLSpanElement;
const chipPoseEl = document.getElementById('chip-pose') as HTMLSpanElement;

const renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1280, 720, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f7f9f5');

const camera = new THREE.PerspectiveCamera(29, 1280 / 720, 0.1, 30);

// Studio 3-point illumination
scene.add(new THREE.AmbientLight('#fffdf5', 1.35));
const keyLight = new THREE.DirectionalLight('#ffffff', 1.55);
keyLight.position.set(2.4, 4.0, 3.4);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight('#fef3c7', 0.65);
fillLight.position.set(-2.6, 1.8, 2.2);
scene.add(fillLight);

function createShadowDisc(radius = 1.45): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  g.addColorStop(0.0, 'rgba(65, 52, 28, 0.28)');
  g.addColorStop(0.55, 'rgba(80, 68, 42, 0.10)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(radius, radius * 0.82), m);
  p.rotation.x = -Math.PI / 2;
  p.position.y = 0.002;
  return p;
}

// Pre-compile sculpted rigs once at startup
const heroRig: SculptedNaiwaRig = createSculptedNaiwaRig({ paletteId: 'naiwa-classic', style: 'soft-sss', bodyRes: 116 });
const milkRig: SculptedNaiwaRig = createSculptedNaiwaRig({ paletteId: 'milk-frog', style: 'anime-mtoon', bodyRes: 100 });
const sproutRig: SculptedNaiwaRig = createSculptedNaiwaRig({ paletteId: 'sprout-pond', style: 'anime-mtoon', bodyRes: 96 });
const deskStage: HighCraftDeskStage = buildHighCraftDeskStage();
const live2dRenderer = new NaiwaLive2DMeshRenderer();

heroRig.headAnchor.add(deskStage.beretMesh);
heroRig.headAnchor.add(deskStage.gogglesMesh);

const heroShadow = createShadowDisc(1.55);
const milkShadow = createShadowDisc(1.05);
const sproutShadow = createShadowDisc(0.95);

scene.add(heroRig.root, heroShadow, milkRig.root, milkShadow, sproutRig.root, sproutShadow, deskStage.group);

const TYPING_SEQ = ['F', 'J', 'D', 'K', 'SPACE', 'S', 'L', 'E', 'I', 'R', 'U', 'ENTER', 'G', 'H', 'SPACE'] as const;
const LEFT_HAND_KEYS = new Set(['Q', 'W', 'E', 'R', 'T', 'A', 'S', 'D', 'F', 'G', 'Z', 'X', 'C', 'V', 'B']);

let currentScene: V2SceneId = 'scene1_img7646_sculpt';
let simClock = 0;
let activeSplit = false;
let lastLeftTarget = { x: -0.22, y: 0.90, z: 0.62 };
let lastRightTarget = { x: 0.22, y: 0.90, z: 0.62 };
let leftPressTimer = 0;
let rightPressTimer = 0;
let lastTypedKey = 'F';

function setSplitMode(split: boolean): void {
  if (activeSplit === split) return;
  activeSplit = split;
  if (split) {
    rootEl.classList.add('split-mode');
    renderer.setSize(640, 720, false);
    camera.aspect = 640 / 720;
  } else {
    rootEl.classList.remove('split-mode');
    renderer.setSize(1280, 720, false);
    camera.aspect = 1280 / 720;
  }
  camera.updateProjectionMatrix();
}

function resetRigDefaults(rig: SculptedNaiwaRig): void {
  rig.root.visible = false;
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.setScalar(1);
  rig.bodyUniforms.uMouthOpen.value = 0;
  rig.bodyUniforms.uMouthSmile.value = 0.05;
  rig.leftEye.uniforms.uUpperLid.value = 0;
  rig.rightEye.uniforms.uUpperLid.value = 0;
  rig.leftEye.uniforms.uHappyArc.value = 0;
  rig.rightEye.uniforms.uHappyArc.value = 0;
  rig.leftEye.uniforms.uGazeOffset.value.set(0.16, -0.03);
  rig.rightEye.uniforms.uGazeOffset.value.set(-0.16, -0.03);
  rig.headYawSpring.target = 0;
  rig.headPitchSpring.target = 0;
}

function configureSceneBase(sceneId: V2SceneId): void {
  currentScene = sceneId;
  resetRigDefaults(heroRig);
  resetRigDefaults(milkRig);
  resetRigDefaults(sproutRig);
  heroShadow.visible = false;
  milkShadow.visible = false;
  sproutShadow.visible = false;
  deskStage.group.visible = false;
  deskStage.beretMesh.visible = false;
  deskStage.gogglesMesh.visible = false;

  if (sceneId === 'scene1_img7646_sculpt') {
    setSplitMode(false);
    scene.background = new THREE.Color('#ffffff');
    heroRig.root.visible = true;
    heroRig.setStyle('soft-sss');
    heroShadow.visible = true;
    heroShadow.position.set(0.02, 0.002, 0.08);
    camera.position.set(0, 1.08, 4.75);
    camera.lookAt(0, 1.02, 0.04);
  } else if (sceneId === 'scene2_mtoon_expressions') {
    setSplitMode(false);
    scene.background = new THREE.Color('#f5f8f2');
    heroRig.root.visible = true;
    heroRig.setStyle('anime-mtoon');
    heroShadow.visible = true;
    heroShadow.position.set(0.02, 0.002, 0.08);
    camera.position.set(0, 1.18, 4.35);
    camera.lookAt(0, 1.12, 0.06);
  } else if (sceneId === 'scene3_ik_typing') {
    setSplitMode(false);
    scene.background = new THREE.Color('#f1f6ee');
    heroRig.root.visible = true;
    heroRig.setStyle('anime-mtoon');
    // Position Naiwa comfortably at standing-desk height so head + beret + full pudding keyboard stay 100% framed!
    heroRig.root.position.set(0, -0.34, 0.14);
    deskStage.group.visible = true;
    deskStage.setTheme('pudding-gold');
    deskStage.beretMesh.visible = true;
    camera.position.set(0.06, 1.72, 3.62);
    camera.lookAt(0, 1.12, 0.42);
  } else if (sceneId === 'scene4_anime_duo') {
    setSplitMode(false);
    scene.background = new THREE.Color('#f0f7ff');
    heroRig.root.visible = true;
    heroRig.setStyle('anime-mtoon');
    milkRig.root.visible = true;
    milkRig.setStyle('anime-mtoon');
    sproutRig.root.visible = true;
    sproutRig.setStyle('anime-mtoon');
    heroShadow.visible = true;
    milkShadow.visible = true;
    sproutShadow.visible = true;
    camera.position.set(0, 1.10, 5.15);
    camera.lookAt(0, 0.98, 0.06);
  } else if (sceneId === 'scene5_dual_engine') {
    setSplitMode(true);
    scene.background = new THREE.Color('#f1f6ee');
    heroRig.root.visible = true;
    heroRig.setStyle('anime-mtoon');
    heroRig.root.position.set(0, -0.34, 0.14);
    deskStage.group.visible = true;
    deskStage.setTheme('cyber-mint');
    deskStage.beretMesh.visible = true;
    camera.position.set(0.0, 1.74, 4.05);
    camera.lookAt(0, 1.12, 0.42);
  }
}

export function stepShowcase(sceneId: V2SceneId, frameIdx: number, dt = 1 / 30): void {
  if (frameIdx === 0 || sceneId !== currentScene) {
    document.body.classList.add('recording-mode');
    configureSceneBase(sceneId);
    simClock = 0;
    leftPressTimer = 0;
    rightPressTimer = 0;
  }

  simClock += dt;
  const t = frameIdx / 30;

  if (sceneId === 'scene1_img7646_sculpt') {
    // Smooth 3/4 IMG_7646 pose -> gentle turntable sweep (-0.66 -> +0.42 -> -0.35) showing seamless 360 organic sculpt!
    const yaw = -0.66 + Math.sin(t * 0.95) * 0.58;
    heroRig.root.rotation.y = yaw;
    heroRig.headYawSpring.target = Math.sin(t * 1.8) * 0.16;
    heroRig.headPitchSpring.target = Math.cos(t * 1.4) * 0.06;

    // Periodic natural soft blink around frame 78
    const blink = Math.max(0, 1 - Math.abs(frameIdx - 78) / 4.5);
    heroRig.leftEye.uniforms.uUpperLid.value = blink;
    heroRig.rightEye.uniforms.uUpperLid.value = blink;

    // Gentle belly-cradle breathing + subtle belly pat at t > 2.6s
    const pat = t > 2.4 ? Math.sin((t - 2.4) * 11) * 0.5 + 0.5 : 0;
    if (t > 2.4 && frameIdx % 16 === 0) heroRig.bellySpring.impulse(0.95);
    heroRig.setBellyHoldPose(Math.sin(t * 2.6) + pat * 0.9);
    heroRig.step(dt, simClock);

    titleEl.textContent = 'Scene 1 · 高精 SDF 有机曲面雕塑（1:1 还原参考原图无缝梨形肚与分指蛙手）';
    chipShaderEl.textContent = '材质：Studio Soft-SSS 次表面软胶着色';
    chipPoseEl.textContent = '四指深棕绿渐变蛙掌 · 三趾蹼足 · 解析法线零接缝';
  } else if (sceneId === 'scene2_mtoon_expressions') {
    // 0..1.4s: Live shader comparison (Soft-SSS -> VRM MToon Cel + Colored Ink Outline!)
    // 1.4..3.3s: Iconic Belly-Laugh (SpringBone belly bounce + happy squint + coral D-mouth + slapping belly!)
    // 3.3..5.0s: Iconic Deadpan Side-Eye Stare
    const isCel = frameIdx >= 32;
    heroRig.setStyle(isCel ? 'anime-mtoon' : 'soft-sss');

    if (frameIdx < 42) {
      heroRig.root.rotation.y = -0.45 + (frameIdx / 42) * 0.45;
      heroRig.setBellyHoldPose(Math.sin(t * 3));
      chipPoseEl.textContent = isCel ? '切换 VRM 1.0 MToon 三阶赛璐璐 + 暖棕外描边' : '对比：原图 Soft-SSS 软胶柔光';
    } else if (frameIdx < 102) {
      // Belly Laugh!
      const lt = (frameIdx - 42) / 30;
      const bounce = Math.abs(Math.sin(lt * 10.5));
      heroRig.root.position.y = bounce * 0.055;
      heroRig.root.rotation.y = Math.sin(lt * 5.2) * 0.18;
      heroRig.headPitchSpring.target = -0.18 - bounce * 0.08;
      heroRig.bodyUniforms.uMouthOpen.value = 0.55 + bounce * 0.32;
      heroRig.leftEye.uniforms.uHappyArc.value = 0.88;
      heroRig.rightEye.uniforms.uHappyArc.value = 0.88;
      if (frameIdx % 8 === 0) heroRig.bellySpring.impulse(1.8);

      // Alternate slapping pot-belly with 2-Bone IK 4-fingered hands!
      const slapL = Math.sin(lt * 16) * 0.045;
      heroRig.setArmTargets(
        { x: -0.24, y: 1.08 + slapL, z: 0.47 + Math.abs(slapL) },
        { x: 0.24, y: 1.08 - slapL, z: 0.47 + Math.abs(slapL) },
        { x: -0.68, y: 1.15, z: -0.04 },
        { x: 0.68, y: 1.15, z: -0.04 },
        0.2,
        -0.2
      );
      chipPoseEl.textContent = '魔性捧腹颠肚狂笑 · SpringBone 肚皮弹性解算';
    } else {
      // Deadpan Side-Eye Stare!
      heroRig.root.position.y = 0;
      heroRig.root.rotation.y = -0.22;
      heroRig.headYawSpring.target = 0.26;
      heroRig.headPitchSpring.target = 0.08;
      heroRig.bodyUniforms.uMouthOpen.value = 0;
      heroRig.bodyUniforms.uMouthSmile.value = -0.04;
      heroRig.leftEye.uniforms.uHappyArc.value = 0;
      heroRig.rightEye.uniforms.uHappyArc.value = 0;
      heroRig.leftEye.uniforms.uUpperLid.value = 0.46;
      heroRig.rightEye.uniforms.uUpperLid.value = 0.46;
      heroRig.leftEye.uniforms.uGazeOffset.value.set(0.26, -0.02);
      heroRig.rightEye.uniforms.uGazeOffset.value.set(0.12, -0.02);
      heroRig.setBellyHoldPose(0.2);
      chipPoseEl.textContent = '「奶蛙之眼」半睑死鱼眼凝视 · 屏幕空间无锯齿嘴线';
    }

    heroRig.step(dt, simClock);
    titleEl.textContent = 'Scene 2 · 二游级 VRM MToon 三阶赛璐璐描边与灵魂表情演绎';
    chipShaderEl.textContent = isCel ? '材质：Anime MToon 赛璐璐 + 可变粗细描边' : '材质：Studio Soft-SSS 软胶';
  } else if (sceneId === 'scene3_ik_typing') {
    // Real-time 2-Bone IK striking 3D pudding mechanical keycaps + mid-scene Goggles & Keyboard Theme switch!
    if (frameIdx === 75) {
      deskStage.gogglesMesh.visible = true;
      deskStage.setTheme('cyber-mint');
    }

    if (frameIdx % 5 === 0) {
      const code = TYPING_SEQ[(frameIdx / 5) % TYPING_SEQ.length];
      lastTypedKey = code;
      const kp = deskStage.pressKey(code);
      heroRig.bellySpring.impulse(0.75);
      const useLeft = code === 'SPACE' ? (frameIdx % 10 === 0) : LEFT_HAND_KEYS.has(code);
      if (useLeft) {
        lastLeftTarget = { x: kp.x - 0.03, y: kp.y + 0.46, z: kp.z - 0.27 };
        leftPressTimer = 1.0;
        heroRig.headYawSpring.target = -0.08;
      } else {
        lastRightTarget = { x: kp.x + 0.03, y: kp.y + 0.46, z: kp.z - 0.27 };
        rightPressTimer = 1.0;
        heroRig.headYawSpring.target = 0.08;
      }
    }

    leftPressTimer = Math.max(0, leftPressTimer - dt * 6.5);
    rightPressTimer = Math.max(0, rightPressTimer - dt * 6.5);
    heroRig.headPitchSpring.target = 0.20;
    heroRig.bodyUniforms.uMouthSmile.value = 0.22;

    heroRig.setArmTargets(
      { x: lastLeftTarget.x, y: lastLeftTarget.y - leftPressTimer * 0.045, z: lastLeftTarget.z },
      { x: lastRightTarget.x, y: lastRightTarget.y - rightPressTimer * 0.045, z: lastRightTarget.z },
      { x: -0.66, y: 1.24, z: -0.02 },
      { x: 0.66, y: 1.24, z: -0.02 },
      -1.52,
      1.52
    );

    deskStage.step(dt);
    heroRig.step(dt, simClock);

    titleEl.textContent = 'Scene 3 · 双骨解析 IK（Two-Bone IK）精准敲击果冻机械键盘 + 潮搭茶饮';
    chipShaderEl.textContent = frameIdx < 75 ? '配饰：丝绒金星贝雷帽 + 手打暴打柠檬茶' : '换装：炫彩蛙眼墨镜 + 冰川薄荷果冻键帽';
    chipPoseEl.textContent = `双骨 IK 实时解算按压 [${lastTypedKey}] · 荷塘冲击波涟漪`;
  } else if (sceneId === 'scene4_anime_duo') {
    // 3 Sculpted Anime Frogs Duo/Trio Stage: Classic Naiwa + Ice-Blue Milk Frog + Matcha Sprout Naiwa!
    const hop = Math.abs(Math.sin(t * 5.8));
    heroRig.root.position.set(-0.42, hop * 0.06, 0.05);
    heroRig.root.rotation.y = 0.34;
    heroRig.bodyUniforms.uMouthOpen.value = 0.48 + hop * 0.25;
    heroRig.leftEye.uniforms.uHappyArc.value = 0.82;
    heroRig.rightEye.uniforms.uHappyArc.value = 0.82;
    heroShadow.position.set(-0.42, 0.002, 0.08);

    milkRig.root.scale.setScalar(0.76);
    milkRig.root.position.set(0.46, Math.abs(Math.cos(t * 5.8)) * 0.06, 0.12);
    milkRig.root.rotation.y = -0.38;
    milkRig.bodyUniforms.uMouthSmile.value = 0.28;
    milkShadow.position.set(0.46, 0.002, 0.15);

    sproutRig.root.scale.setScalar(0.58);
    sproutRig.root.position.set(-1.02, Math.abs(Math.sin(t * 5.8 + 1.1)) * 0.05, -0.10);
    sproutRig.root.rotation.y = Math.sin(t * 3.2) * 0.25;
    sproutRig.bodyUniforms.uMouthOpen.value = 0.35;
    sproutShadow.position.set(-1.02, 0.002, -0.06);

    // Center High-Five between Golden Naiwa's right hand & Milk Frog's left hand!
    const clapWave = Math.sin(t * 5.8) * 0.5 + 0.5;
    heroRig.setArmTargets(
      { x: -0.28, y: 1.06, z: 0.46 },
      { x: 0.36, y: 1.24 + clapWave * 0.18, z: 0.34 },
      { x: -0.65, y: 1.10, z: -0.05 },
      { x: 0.55, y: 1.05, z: -0.10 },
      0.16,
      -0.45
    );
    milkRig.setArmTargets(
      { x: -0.38, y: 1.28 + clapWave * 0.18, z: 0.34 },
      { x: 0.28, y: 1.06, z: 0.46 },
      { x: -0.55, y: 1.05, z: -0.10 },
      { x: 0.65, y: 1.10, z: -0.05 },
      0.45,
      -0.16
    );
    sproutRig.setBellyHoldPose(Math.sin(t * 5.8));

    if (frameIdx % 12 === 0) {
      heroRig.bellySpring.impulse(1.2);
      milkRig.bellySpring.impulse(1.0);
    }

    heroRig.step(dt, simClock);
    milkRig.step(dt, simClock + 0.5);
    sproutRig.step(dt, simClock + 1.1);

    titleEl.textContent = 'Scene 4 · 二游赛璐璐多角色剧场（经典奶蛙 × 亚马逊蓝趾牛奶蛙 × 荷塘抹茶蛙）';
    chipShaderEl.textContent = '三款高精 SDF 雕塑皮肤同台 · 独立色调暗部补偿';
    chipPoseEl.textContent = '跨角色双骨 IK 跃起击掌 + 同频律动';
  } else if (sceneId === 'scene5_dual_engine') {
    // Left 640x720: 3D SDF + VRM MToon + 2-Bone IK | Right 640x720: 2.5D Live2D ArtMesh + Warp/Rotation Deformer!
    let leftDown = false;
    let rightDown = false;
    if (frameIdx % 6 < 3) {
      const idx = Math.floor(frameIdx / 6);
      const code = TYPING_SEQ[idx % TYPING_SEQ.length];
      lastTypedKey = code;
      if (frameIdx % 6 === 0) {
        const kp = deskStage.pressKey(code);
        heroRig.bellySpring.impulse(0.65);
        if (LEFT_HAND_KEYS.has(code)) {
          lastLeftTarget = { x: kp.x - 0.03, y: kp.y + 0.46, z: kp.z - 0.27 };
          leftPressTimer = 1.0;
        } else {
          lastRightTarget = { x: kp.x + 0.03, y: kp.y + 0.46, z: kp.z - 0.27 };
          rightPressTimer = 1.0;
        }
      }
      leftDown = LEFT_HAND_KEYS.has(code);
      rightDown = !leftDown;
    }

    leftPressTimer = Math.max(0, leftPressTimer - dt * 6.5);
    rightPressTimer = Math.max(0, rightPressTimer - dt * 6.5);
    const lookYaw = Math.sin(t * 2.2) * 0.20;
    heroRig.headYawSpring.target = lookYaw;
    heroRig.headPitchSpring.target = 0.18;

    heroRig.setArmTargets(
      { x: lastLeftTarget.x, y: lastLeftTarget.y - leftPressTimer * 0.045, z: lastLeftTarget.z },
      { x: lastRightTarget.x, y: lastRightTarget.y - rightPressTimer * 0.045, z: lastRightTarget.z },
      { x: -0.66, y: 1.24, z: -0.02 },
      { x: 0.66, y: 1.24, z: -0.02 },
      -1.52,
      1.52
    );

    deskStage.step(dt);
    heroRig.step(dt, simClock);

    // Render Right-Half 2.5D Live2D ArtMesh Deformer in exact lockstep!
    live2dRenderer.render(ctx2d, 640, 720, {
      warp: {
        angleX: Math.sin(t * 2.2) * 0.65,
        angleY: Math.cos(t * 1.7) * 0.35,
        breathe: Math.sin(simClock * 2.4),
        jiggleY: heroRig.bellySpring.value,
      },
      gazeX: Math.sin(t * 2.2) * 0.7,
      gazeY: 0.25,
      mouthOpen: frameIdx > 105 ? 0.65 : 0.0,
      leftKeyActive: leftDown,
      rightKeyActive: rightDown,
      activeKeyLabel: lastTypedKey,
    });

    titleEl.textContent = 'Scene 5 · 双引擎同屏同步（左：3D SDF/MToon 双骨IK | 右：2.5D 类Live2D 艺术网格变形）';
    chipShaderEl.textContent = '同时支持外部 .glb / .vrm 二游角色模型直导';
    chipPoseEl.textContent = `3D 与 2.5D ArtMesh 毫秒同步敲击 [${lastTypedKey}]`;
  }

  teleEl.textContent = `30 FPS · Frame ${String(frameIdx + 1).padStart(3, '0')}/150 · ${(frameIdx / 30).toFixed(2)}s`;
  renderer.render(scene, camera);
}

window.__stepShowcase = stepShowcase;
stepShowcase('scene1_img7646_sculpt', 0, 1 / 30);
window.__showcaseReady = true;

// Interactive browser bench mode when opened directly by user!
document.querySelectorAll<HTMLButtonElement>('.bench-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.body.classList.remove('recording-mode');
    document.querySelectorAll('.bench-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const sc = (btn.dataset.scene as V2SceneId) || 'scene1_img7646_sculpt';
    configureSceneBase(sc);
  });
});
