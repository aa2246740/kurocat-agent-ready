import idleUrl from './assets/dafeiyu/notail_idle.webp';
import blinkUrl from './assets/dafeiyu/notail_blink.webp';
import shyUrl from './assets/dafeiyu/notail_shy.webp';
import happyUrl from './assets/dafeiyu/notail_happy2.webp';

import referenceJson from '../src-tauri/protocol/dafeiyu-motion-2d.json?raw';
import type { Motion2d } from './characterMotion2d';
import { ProceduralCharacterRenderer, type ProceduralLayout } from './proceduralCharacterRenderer';
export interface DaFeiYuLayout extends ProceduralLayout {
  cursor?: { x: number; y: number } | null;
  keyboardLayout?: '65' | '98' | '108' | 'macbook';
  peekAmount?: number;
}
export const dafeiyuMotion = JSON.parse(referenceJson) as Motion2d;

/** Built-in adapter; all animation and drawing logic lives in the shared player. */
export class DaFeiYuRenderer extends ProceduralCharacterRenderer {
  private releaseBuiltinSprites: () => void;
  constructor() {
    const urls = { idle: idleUrl, blink: blinkUrl, shy: shyUrl, happy: happyUrl };
    const sprites = {} as Record<keyof typeof urls, HTMLImageElement>;
    const images = new Map<keyof typeof urls, HTMLImageElement>();
    for (const key of Object.keys(urls) as Array<keyof typeof urls>) {
      Object.defineProperty(sprites, key, { get: () => {
        let image = images.get(key);
        if (!image) {
          image = new Image();
          image.decoding = 'async';
          image.src = urls[key];
          images.set(key, image);
        }
        return image;
      } });
    }
    super(JSON.parse(referenceJson) as Motion2d, sprites);
    this.releaseBuiltinSprites = () => images.clear();
  }

  public setKeyboardLayout(layout: '65' | '98' | '108' | 'macbook'): void {
    const compact = { ...dafeiyuMotion.layouts.compact };
    this.motion.body.typingShiftPx[0] = dafeiyuMotion.body.typingShiftPx[0];
    if (layout === '98') {
      compact.logicalSize = [480, 450];
      compact.bodyCenter = [232, 365];
      compact.drawWidth = 265;
      compact.keyboardCenter = [264, 355];
      compact.keyboardSize = [342, 96];
      compact.keyboardTiltRad = 2.8 * Math.PI / 180;
      compact.mouseBase = [62, 328];
      compact.mouseBodyShift = -84;
      compact.petEllipseCenter = [241.6 / 480, 216.6 / 450];
      compact.petEllipseRadius = [105 * 265 / 262 / 480, 118.8 * 265 / 262 / 450];
      this.motion.body.typingShiftPx[0] = 18;
    } else if (layout === 'macbook') {
      compact.keyboardSize = [266, 88];
    }
    this.motion.layouts.compact = compact;
  }

  public releaseSprites(): void { this.releaseBuiltinSprites(); }

  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;

    const dir = isLeft ? 1 : -1;
    const slide = (1 - Math.min(1, peekP)) * 24;

    ctx.save();
    ctx.globalAlpha *= alpha;

    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      const anchorX = edgeX - dir * slide;

      ctx.save();
      ctx.translate(anchorX, py);
      ctx.scale(dir, 1);

      // Subtle soft shadow behind the gripping chibi hand & cuff
      ctx.fillStyle = 'rgba(24, 26, 46, 0.14)';
      ctx.beginPath();
      ctx.ellipse(12.8, 2.2, 10.6, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1) Navy sailor sleeve stub emerging from behind the vertical screen border (x = -18 .. +5.2)
      const sleeveGrad = ctx.createLinearGradient(-18, 0, 5.2, 0);
      sleeveGrad.addColorStop(0, '#1f223b');
      sleeveGrad.addColorStop(0.55, '#272b4b');
      sleeveGrad.addColorStop(1, '#31365e');

      ctx.fillStyle = sleeveGrad;
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
      ctx.lineTo(5.2, 11.4);
      ctx.quadraticCurveTo(-4, 10.2, -18, 9.4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#181a2e';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
      ctx.moveTo(-18, 9.4);
      ctx.quadraticCurveTo(-4, 10.2, 5.2, 11.4);
      ctx.stroke();

      // Subtle silver sailor cuff trim + tiny gold button right inside the border edge
      ctx.strokeStyle = 'rgba(205, 212, 232, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2.0, -9.4);
      ctx.lineTo(2.0, 9.4);
      ctx.stroke();
      ctx.fillStyle = '#e7c67b';
      ctx.beginPath();
      ctx.arc(2.0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // 2) Scalloped white ruffled lace cuff flush along the border edge
      ctx.fillStyle = '#f8f9fe';
      ctx.strokeStyle = '#252844';
      ctx.lineWidth = 1.8;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(6.6, i * 4.2, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(6.1, 0, 3.2, 9.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) Plump round peach chibi hand gripping inward onto the screen (x ≈ +6 .. +22)
      ctx.fillStyle = '#fde7df';
      ctx.strokeStyle = '#3d2c35';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(14.0, 0, 8.2, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Soft warm blush shade on the lower curve of the plump hand
      ctx.fillStyle = 'rgba(235, 168, 158, 0.24)';
      ctx.beginPath();
      ctx.ellipse(14.8, 3.0, 5.2, 2.4, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Glossy white highlight dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(12.0, -2.3, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }
}
