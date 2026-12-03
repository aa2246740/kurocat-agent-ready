import * as THREE from 'three';
import { NaiwaV3Stage } from './naiwaV3Stage';
import { ComboFeverController, renderComboFeverOverlay2D } from './comboFeverVfx';

const VK_TO_NAIWA_KEY: Record<number, string> = {
  0x1b: 'ESC',
  0xc0: 'BACKQUOTE',
  0x30: '0', 0x31: '1', 0x32: '2', 0x33: '3', 0x34: '4',
  0x35: '5', 0x36: '6', 0x37: '7', 0x38: '8', 0x39: '9',
  0xbd: 'MINUS', 0xbb: 'EQUAL', 0x08: 'BACKSPACE',
  0x09: 'TAB',
  0xdb: 'LBRACKET', 0xdd: 'RBRACKET', 0xdc: 'BACKSLASH',
  0x14: 'CAPS',
  0xba: 'SEMICOLON', 0xde: 'QUOTE', 0x0d: 'ENTER',
  0x10: 'LSHIFT', 0xa0: 'LSHIFT', 0xa1: 'RSHIFT',
  0xbc: 'COMMA', 0xbe: 'DOT', 0xbf: 'SLASH',
  0x11: 'CTRL', 0xa2: 'CTRL', 0xa3: 'RCTRL',
  0x5b: 'WIN', 0x5c: 'WIN',
  0x12: 'ALT', 0xa4: 'ALT', 0xa5: 'RALT',
  0x20: 'SPACE',
  0x25: 'LEFT', 0x26: 'UP', 0x27: 'RIGHT', 0x28: 'DOWN',
  0x2d: 'INS', 0x2e: 'DEL', 0x24: 'HOME', 0x23: 'END', 0x21: 'PGUP', 0x22: 'PGDN',
  0x2c: 'PRTSC', 0x91: 'SCRLK', 0x13: 'PAUSE',
  0xad: 'MUTE', 0xae: 'VOLDN', 0xaf: 'VOLUP',
  0x90: 'NUMLOCK', 0x6f: 'NUMDIV', 0x6a: 'NUMMUL', 0x6d: 'NUMSUB', 0x6b: 'NUMADD',
  0x6e: 'NUMDOT', 0x10d: 'NUMENTER',
  0x60: 'NUM0', 0x61: 'NUM1', 0x62: 'NUM2', 0x63: 'NUM3', 0x64: 'NUM4',
  0x65: 'NUM5', 0x66: 'NUM6', 0x67: 'NUM7', 0x68: 'NUM8', 0x69: 'NUM9',
};
for (let code = 0x41; code <= 0x5a; code++) {
  VK_TO_NAIWA_KEY[code] = String.fromCharCode(code);
}
for (let f = 1; f <= 12; f++) {
  VK_TO_NAIWA_KEY[0x6f + f] = `F${f}`;
}

const DOM_CODE_TO_NAIWA_KEY: Record<string, string> = {
  Escape: 'ESC', Backquote: 'BACKQUOTE',
  Digit0: '0', Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4',
  Digit5: '5', Digit6: '6', Digit7: '7', Digit8: '8', Digit9: '9',
  Minus: 'MINUS', Equal: 'EQUAL', Backspace: 'BACKSPACE',
  Tab: 'TAB', BracketLeft: 'LBRACKET', BracketRight: 'RBRACKET', Backslash: 'BACKSLASH',
  CapsLock: 'CAPS', Semicolon: 'SEMICOLON', Quote: 'QUOTE', Enter: 'ENTER',
  ShiftLeft: 'LSHIFT', ShiftRight: 'RSHIFT',
  Comma: 'COMMA', Period: 'DOT', Slash: 'SLASH',
  ControlLeft: 'CTRL', ControlRight: 'RCTRL',
  MetaLeft: 'WIN', MetaRight: 'WIN',
  AltLeft: 'ALT', AltRight: 'RALT',
  Space: 'SPACE',
  ArrowLeft: 'LEFT', ArrowUp: 'UP', ArrowRight: 'RIGHT', ArrowDown: 'DOWN',
  Insert: 'INS', Delete: 'DEL', Home: 'HOME', End: 'END', PageUp: 'PGUP', PageDown: 'PGDN',
  NumLock: 'NUMLOCK', NumpadDivide: 'NUMDIV', NumpadMultiply: 'NUMMUL',
  NumpadSubtract: 'NUMSUB', NumpadAdd: 'NUMADD', NumpadDecimal: 'NUMDOT', NumpadEnter: 'NUMENTER',
  Numpad0: 'NUM0', Numpad1: 'NUM1', Numpad2: 'NUM2', Numpad3: 'NUM3', Numpad4: 'NUM4',
  Numpad5: 'NUM5', Numpad6: 'NUM6', Numpad7: 'NUM7', Numpad8: 'NUM8', Numpad9: 'NUM9',
};
for (let code = 65; code <= 90; code++) {
  const ch = String.fromCharCode(code);
  DOM_CODE_TO_NAIWA_KEY[`Key${ch}`] = ch;
}
for (let f = 1; f <= 12; f++) {
  DOM_CODE_TO_NAIWA_KEY[`F${f}`] = `F${f}`;
}

export class NaiwaDesktopBridge {
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(25, 1.0, 0.1, 30);
  private stage: NaiwaV3Stage | null = null;
  private combo = new ComboFeverController();
  private fxCanvas: HTMLCanvasElement | null = null;
  private fxCtx: CanvasRenderingContext2D | null = null;
  private readonly webglCanvas: HTMLCanvasElement;
  private visible = false;
  private fxDirty = false;
  private lastMouseNX = 0.5;
  private lastMouseNY = 0.5;
  private pendingLayout: 'ansi65' | 'ansi108' = 'ansi65';
  private pendingWhite = false;
  private browserListenersAttached = false;
  private readonly onDomKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onDomKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onDomBlurBound: () => void;

  constructor(webglCanvas: HTMLCanvasElement) {
    this.webglCanvas = webglCanvas;
    this.camera.position.set(0, 2.02, 4.78);
    this.camera.lookAt(0, 0.44, 0.46);

    this.scene.add(new THREE.AmbientLight('#ffffff', 1.52));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.38);
    keyLight.position.set(2.1, 4.3, 3.8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#fffbeb', 0.62);
    fillLight.position.set(-2.4, 2.1, 2.6);
    this.scene.add(fillLight);

    this.onDomKeyDownBound = (e: KeyboardEvent) => {
      if (!this.visible) return;
      const kid = DOM_CODE_TO_NAIWA_KEY[e.code];
      if (kid) this.handleKeyIdDown(kid, e.repeat);
    };
    this.onDomKeyUpBound = (e: KeyboardEvent) => {
      if (!this.visible) return;
      const kid = DOM_CODE_TO_NAIWA_KEY[e.code];
      if (kid) this.handleKeyIdUp(kid);
    };
    this.onDomBlurBound = () => {
      this.releaseAllKeys();
    };

    if (typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window)) {
      window.addEventListener('keydown', this.onDomKeyDownBound);
      window.addEventListener('keyup', this.onDomKeyUpBound);
      window.addEventListener('blur', this.onDomBlurBound);
      this.browserListenersAttached = true;
    }
  }

  private ensureStage(): NaiwaV3Stage {
    if (!this.stage) {
      this.stage = new NaiwaV3Stage({ paletteId: 'naiwa-classic', style: 'soft-sss' });
      this.stage.setKeyboardLayout(this.pendingLayout);
      this.stage.setKeyboardCaseTheme(this.pendingWhite ? 'matcha-cream' : 'obsidian-orange');
      this.scene.add(this.stage.root);
    }
    if (!this.fxCanvas && typeof document !== 'undefined' && this.webglCanvas.parentElement) {
      const c = document.createElement('canvas');
      c.id = 'naiwa-v5-fx-overlay';
      c.style.position = 'absolute';
      c.style.inset = '0';
      c.style.width = '100%';
      c.style.height = '100%';
      c.style.pointerEvents = 'none';
      c.style.zIndex = '4';
      this.webglCanvas.parentElement.appendChild(c);
      this.fxCanvas = c;
      this.fxCtx = c.getContext('2d');
    }
    return this.stage;
  }

  public setVisible(active: boolean): void {
    this.visible = active;
    if (this.fxCanvas) {
      this.fxCanvas.style.display = active ? 'block' : 'none';
      if (!active && this.fxCtx) {
        this.fxCtx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
        this.fxDirty = false;
      }
    }
    if (!active && this.stage) {
      this.stage.releaseAllKeys();
      this.combo.reset();
    } else if (active) {
      this.ensureStage();
    }
  }

  public setKeyboardConfig(layoutRaw: string, white: boolean): void {
    this.pendingLayout = layoutRaw === '108' || layoutRaw === '98' ? 'ansi108' : 'ansi65';
    this.pendingWhite = white;
    if (this.stage) {
      this.stage.setKeyboardLayout(this.pendingLayout);
      this.stage.setKeyboardCaseTheme(white ? 'matcha-cream' : 'obsidian-orange');
    }
  }

  public onVkDown(vk: number, repeat = false): void {
    const kid = VK_TO_NAIWA_KEY[vk];
    if (kid) this.handleKeyIdDown(kid, repeat);
  }

  public onVkUp(vk: number): void {
    const kid = VK_TO_NAIWA_KEY[vk];
    if (kid) this.handleKeyIdUp(kid);
  }

  private handleKeyIdDown(kid: string, repeat: boolean): void {
    const st = this.ensureStage();
    const res = st.keyDown(kid, null);
    const vis = st.getHeldKeyVisuals();
    if (!repeat && res && res.keyId) {
      const matched = vis.find((v) => v.keyId === res.keyId) ?? vis[0];
      if (matched) {
        this.combo.recordKeyHit(
          matched.label,
          { x: matched.worldX, y: matched.worldY, z: matched.worldZ },
          { keyId: matched.keyId, accent: matched.accent, effector: matched.effector, held: true },
        );
      }
    }
    this.combo.syncHeldKeys(vis);
  }

  private handleKeyIdUp(kid: string): void {
    if (!this.stage) return;
    this.stage.keyUp(kid);
    this.combo.syncHeldKeys(this.stage.getHeldKeyVisuals());
  }

  public releaseAllKeys(): void {
    if (!this.stage) return;
    this.stage.releaseAllKeys();
    this.combo.syncHeldKeys([]);
  }

  public onMouseMove(nx: number, ny: number): void {
    this.lastMouseNX = nx;
    this.lastMouseNY = ny;
    this.stage?.triggerMouseMoveAndClick(nx * 2 - 1, ny * 2 - 1, 'none');
  }

  public onMouseDown(button: string): void {
    const b = button === 'left' ? 'left' : button === 'right' ? 'right' : 'none';
    this.stage?.triggerMouseMoveAndClick(this.lastMouseNX * 2 - 1, this.lastMouseNY * 2 - 1, b);
  }

  public isBusy(): boolean {
    if (!this.visible || !this.stage) return false;
    return (
      !this.stage.isSettled() ||
      this.combo.displayEnergy > 0.02 ||
      this.combo.popups.length > 0 ||
      this.combo.callouts.length > 0 ||
      this.combo.sparks.length > 0 ||
      this.combo.bursts.length > 0
    );
  }

  public stepAndRender(
    renderer: THREE.WebGLRenderer,
    dt: number,
    showKeyBubbles: boolean,
    privacyMode: boolean,
  ): void {
    const st = this.ensureStage();
    const w = Math.max(2, this.webglCanvas.width);
    const h = Math.max(2, this.webglCanvas.height);
    const aspect = w / h;
    if (Math.abs(this.camera.aspect - aspect) > 1e-3) {
      this.camera.aspect = aspect;
      // Auto-fit portrait/square desktop pet windows as well as 16:9 windows without clipping keyboard edges!
      const fitScale = aspect < 1.45 ? 1.45 / Math.max(0.68, aspect) : 1.0;
      const distMul = (this.pendingLayout === 'ansi108' ? 1.04 : 0.98) * fitScale;
      this.camera.position.set(0, 2.02 * Math.pow(fitScale, 0.45), 4.78 * distMul);
      this.camera.lookAt(0, 0.44, 0.46);
      this.camera.updateProjectionMatrix();
    }

    const held = st.getHeldKeyVisuals();
    if (privacyMode) {
      st.setFaceMode('happyArc');
    } else if (this.combo.tier >= 3) {
      st.setFaceMode('limitBreak');
    } else if (held.length >= 3 || this.combo.tier >= 1) {
      st.setFaceMode('focused');
    } else if (held.length >= 1) {
      st.setFaceMode('happyArc');
    } else {
      st.setFaceMode('cute');
    }

    st.setAwakeningState(this.combo.displayEnergy, this.combo.tier);
    st.step(dt);
    this.combo.syncHeldKeys(showKeyBubbles && !privacyMode ? st.getHeldKeyVisuals() : []);
    this.combo.step(dt);

    this.camera.updateMatrixWorld();
    renderer.render(this.scene, this.camera);

    if (this.fxCanvas && this.fxCtx) {
      if (this.fxCanvas.width !== w || this.fxCanvas.height !== h) {
        this.fxCanvas.width = w;
        this.fxCanvas.height = h;
        this.fxDirty = true;
      }
      const hasFx = this.combo.hasActiveVisuals(showKeyBubbles && !privacyMode);
      if (!hasFx) {
        // 仅在由有画面转为空画面时清屏一次，避免空载每帧触碰 2D Canvas 导致 WebKit 合成层重提交
        if (this.fxDirty) {
          this.fxCtx.clearRect(0, 0, w, h);
          this.fxDirty = false;
        }
      } else {
        renderComboFeverOverlay2D(this.fxCtx, w, h, this.combo, st.getProjectedAnchors(this.camera, w, h));
        this.fxDirty = true;
      }
    }
  }

  public dispose(): void {
    if (this.browserListenersAttached && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onDomKeyDownBound);
      window.removeEventListener('keyup', this.onDomKeyUpBound);
      window.removeEventListener('blur', this.onDomBlurBound);
      this.browserListenersAttached = false;
    }
    if (this.stage) {
      this.stage.dispose();
      this.stage = null;
    }
    if (this.fxCanvas) {
      this.fxCanvas.remove();
      this.fxCanvas = null;
      this.fxCtx = null;
      this.fxDirty = false;
    }
  }
}
