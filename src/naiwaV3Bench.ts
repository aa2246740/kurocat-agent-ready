import * as THREE from 'three';
import { NaiwaV3Stage } from './studio/naiwaV3Stage.ts';
import { ComboFeverController, renderComboFeverOverlay2D } from './studio/comboFeverVfx.ts';

const webglCanvas = document.getElementById('webgl-canvas') as HTMLCanvasElement;
const fxCanvas = document.getElementById('fx-canvas') as HTMLCanvasElement;
const fxCtx = fxCanvas.getContext('2d')!;

const renderer = new THREE.WebGLRenderer({ canvas: webglCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1280, 720, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#ffffff');

// Elevated KuroCat Studio Front Camera (matches zoom_mouse_0s.png framing with generous crown headroom!)
const camera = new THREE.PerspectiveCamera(29, 1280 / 720, 0.1, 30);
camera.position.set(0, 2.22, 4.32);
camera.lookAt(0, 0.64, 0.46);

scene.add(new THREE.AmbientLight('#fffef8', 1.38));
const keyLight = new THREE.DirectionalLight('#ffffff', 1.48);
keyLight.position.set(2.2, 4.2, 3.5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight('#fef3c7', 0.62);
fillLight.position.set(-2.5, 2.0, 2.4);
scene.add(fillLight);

const stage = new NaiwaV3Stage({ paletteId: 'naiwa-classic', style: 'anime-mtoon' });
scene.add(stage.root);

const comboCtrl = new ComboFeverController();

function renderFrame(): void {
  camera.updateMatrixWorld();
  renderer.render(scene, camera);
  const anchors = stage.getProjectedAnchors(camera, 1280, 720);
  renderComboFeverOverlay2D(fxCtx, 1280, 720, comboCtrl, anchors);
}

declare global {
  interface Window {
    __v3Ready?: boolean;
    __stage?: NaiwaV3Stage;
    __combo?: ComboFeverController;
    __camera?: THREE.PerspectiveCamera;
    __stepV3?: (dt: number) => void;
    __renderV3?: () => void;
  }
}

window.__stage = stage;
window.__combo = comboCtrl;
window.__camera = camera;
window.__stepV3 = (dt: number) => {
  stage.step(dt);
  comboCtrl.step(dt);
  renderFrame();
};
window.__renderV3 = renderFrame;

renderFrame();
window.__v3Ready = true;
