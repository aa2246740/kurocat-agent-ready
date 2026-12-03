// 2.5D Live2D-Style Deformable Layered Vector ArtMesh + Warp/Rotation Deformer Engine for KuroCat-Agent-Ready V2
// Applies WarpDeformer directly to high-DPI Bezier control points (zero raster triangle seam lines!)
// and RotationDeformer to pivot-preserving 4-fingered olive-gradient arms!

export interface Point2D {
  x: number;
  y: number;
}

export interface WarpDeformerParams {
  angleX: number;   // -1..1 pseudo-3D yaw parallax
  angleY: number;   // -1..1 pseudo-3D pitch parallax
  breathe: number;  // -1..1 chest/belly expansion
  jiggleY: number;  // SpringBone vertical bounce
}

export function evalWarpDeformer(u: number, v: number, params: WarpDeformerParams): Point2D {
  const cx = u - 0.5;
  const cy = v - 0.55;
  const radialFalloff = Math.max(0, 1 - Math.hypot(cx * 1.35, cy * 1.15));

  const headMask = Math.max(0, Math.min(1, (0.48 - v) / 0.32));
  const bellyMask = Math.exp(-Math.pow((v - 0.58) / 0.20, 2)) * Math.max(0, 1 - Math.abs(cx) * 2.4);

  const dx =
    params.angleX * 0.045 * (0.35 + 0.65 * headMask) * (0.4 + 0.6 * radialFalloff) +
    cx * bellyMask * params.breathe * 0.048;

  const dy =
    params.angleY * 0.032 * (0.35 + 0.65 * headMask) -
    bellyMask * (params.breathe * 0.018 + params.jiggleY * 0.038);

  return { x: u + dx, y: v + dy };
}

export function evalRotationDeformer(pt: Point2D, pivot: Point2D, angleRad: number): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const rx = pt.x - pivot.x;
  const ry = pt.y - pivot.y;
  return {
    x: pivot.x + rx * c - ry * s,
    y: pivot.y + rx * s + ry * c,
  };
}

export class NaiwaLive2DMeshRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: {
      warp: WarpDeformerParams;
      gazeX: number;
      gazeY: number;
      mouthOpen: number;
      leftKeyActive: boolean;
      rightKeyActive: boolean;
      activeKeyLabel: string;
    }
  ): void {
    ctx.clearRect(0, 0, width, height);

    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#f7faf4');
    bg.addColorStop(1, '#e8f1e4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const scale = Math.min(width / 580, height / 700);
    const sw = 512;
    const sh = 640;
    const ox = (width - sw * scale) * 0.5;
    const oy = height * 0.055;

    // Helper mapping design-space (512x640) through WarpDeformer to screen pixels
    const wp = (dx: number, dy: number): Point2D => {
      const w = evalWarpDeformer(dx / sw, dy / sh, state.warp);
      return { x: ox + w.x * sw * scale, y: oy + w.y * sh * scale };
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Ground soft contact shadow
    const shGrad = ctx.createRadialGradient(width * 0.5, oy + 575 * scale, 10, width * 0.5, oy + 575 * scale, 150 * scale);
    shGrad.addColorStop(0, 'rgba(72, 54, 24, 0.24)');
    shGrad.addColorStop(1, 'rgba(72, 54, 24, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(width * 0.5, oy + 575 * scale, 148 * scale, 24 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Sculpted 3-toed webbed olive-gradient anime legs
    for (const s of [-1, 1]) {
      const lx = 256 + s * 62;
      const pTopL = wp(lx - s * 34, 430);
      const pTopR = wp(lx + s * 38, 430);
      const legGrad = ctx.createLinearGradient(pTopL.x, pTopL.y, pTopL.x, oy + 575 * scale);
      legGrad.addColorStop(0, '#f4c74e');
      legGrad.addColorStop(0.55, '#b8943c');
      legGrad.addColorStop(0.82, '#6f5c2d');
      legGrad.addColorStop(1, '#4b3e1c');

      ctx.fillStyle = legGrad;
      ctx.strokeStyle = '#523a19';
      ctx.lineWidth = 4.2 * scale;

      const pAnkIn = wp(lx - s * 20, 548);
      const pToe1 = wp(lx - s * 22, 576);
      const pToe2 = wp(lx + s * 24, 578);
      const pToe3 = wp(lx + s * 62, 566);
      const pAnkOut = wp(lx + s * 24, 542);

      ctx.beginPath();
      ctx.moveTo(pTopL.x, pTopL.y);
      ctx.lineTo(pAnkIn.x, pAnkIn.y);
      ctx.quadraticCurveTo(ox + (lx - s * 40) * scale, oy + 572 * scale, pToe1.x, pToe1.y);
      ctx.quadraticCurveTo(ox + (lx + s * 4) * scale, oy + 586 * scale, pToe2.x, pToe2.y);
      ctx.quadraticCurveTo(ox + (lx + s * 64) * scale, oy + 578 * scale, pToe3.x, pToe3.y);
      ctx.lineTo(pAnkOut.x, pAnkOut.y);
      ctx.lineTo(pTopR.x, pTopR.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. Deformable Pear Body (WarpDeformer control points!)
    const pCrown = wp(256, 84);
    const cHR1 = wp(316, 84), cHR2 = wp(324, 150), pNeckR = wp(336, 210);
    const cBR1 = wp(354, 266), cBR2 = wp(414, 318), pBellyR = wp(408, 392);
    const cHipR1 = wp(402, 464), cHipR2 = wp(344, 494), pBottom = wp(256, 494);
    const cHipL1 = wp(168, 494), cHipL2 = wp(110, 464), pBellyL = wp(104, 392);
    const cBL1 = wp(98, 318), cBL2 = wp(158, 266), pNeckL = wp(176, 210);
    const cHL1 = wp(188, 150), cHL2 = wp(196, 84);

    ctx.beginPath();
    ctx.moveTo(pCrown.x, pCrown.y);
    ctx.bezierCurveTo(cHR1.x, cHR1.y, cHR2.x, cHR2.y, pNeckR.x, pNeckR.y);
    ctx.bezierCurveTo(cBR1.x, cBR1.y, cBR2.x, cBR2.y, pBellyR.x, pBellyR.y);
    ctx.bezierCurveTo(cHipR1.x, cHipR1.y, cHipR2.x, cHipR2.y, pBottom.x, pBottom.y);
    ctx.bezierCurveTo(cHipL1.x, cHipL1.y, cHipL2.x, cHipL2.y, pBellyL.x, pBellyL.y);
    ctx.bezierCurveTo(cBL1.x, cBL1.y, cBL2.x, cBL2.y, pNeckL.x, pNeckL.y);
    ctx.bezierCurveTo(cHL1.x, cHL1.y, cHL2.x, cHL2.y, pCrown.x, pCrown.y);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(pCrown.x - 30 * scale, pCrown.y, pBottom.x + 30 * scale, pBottom.y);
    bodyGrad.addColorStop(0, '#fae97d');
    bodyGrad.addColorStop(0.45, '#f6cc52');
    bodyGrad.addColorStop(1, '#eeb63b');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Inner Cel-Shadow + Cream Belly + Anime Rim Highlight clipped cleanly to deformed body silhouette!
    ctx.save();
    ctx.clip();

    const pShade = wp(318, 395);
    ctx.fillStyle = 'rgba(214, 138, 38, 0.24)';
    ctx.beginPath();
    ctx.ellipse(pShade.x, pShade.y, 138 * scale, 148 * scale, -0.22, 0, Math.PI * 2);
    ctx.fill();

    const pBellyCenter = wp(252, 348);
    const bellyGrad = ctx.createRadialGradient(
      pBellyCenter.x - 10 * scale, pBellyCenter.y - 12 * scale, 16 * scale,
      pBellyCenter.x, pBellyCenter.y, 108 * scale
    );
    bellyGrad.addColorStop(0, '#efe0b4');
    bellyGrad.addColorStop(0.86, '#e2ca92');
    bellyGrad.addColorStop(1, 'rgba(226, 202, 146, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(pBellyCenter.x, pBellyCenter.y, (104 + state.warp.breathe * 5) * scale, 106 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Anime Rim Kick along upper-left crown
    ctx.strokeStyle = 'rgba(255, 253, 228, 0.80)';
    ctx.lineWidth = 5.5 * scale;
    ctx.beginPath();
    ctx.arc(pCrown.x - 4 * scale, pCrown.y + 62 * scale, 58 * scale, Math.PI * 0.96, Math.PI * 1.48);
    ctx.stroke();

    ctx.restore();

    // Full continuous colored-ink outer MToon outline around entire pear body!
    ctx.beginPath();
    ctx.moveTo(pCrown.x, pCrown.y);
    ctx.bezierCurveTo(cHR1.x, cHR1.y, cHR2.x, cHR2.y, pNeckR.x, pNeckR.y);
    ctx.bezierCurveTo(cBR1.x, cBR1.y, cBR2.x, cBR2.y, pBellyR.x, pBellyR.y);
    ctx.bezierCurveTo(cHipR1.x, cHipR1.y, cHipR2.x, cHipR2.y, pBottom.x, pBottom.y);
    ctx.bezierCurveTo(cHipL1.x, cHipL1.y, cHipL2.x, cHipL2.y, pBellyL.x, pBellyL.y);
    ctx.bezierCurveTo(cBL1.x, cBL1.y, cBL2.x, cBL2.y, pNeckL.x, pNeckL.y);
    ctx.bezierCurveTo(cHL1.x, cHL1.y, cHL2.x, cHL2.y, pCrown.x, pCrown.y);
    ctx.closePath();
    ctx.strokeStyle = '#523a19';
    ctx.lineWidth = 4.5 * scale;
    ctx.stroke();

    // Cute Velvet Crimson Beret with Gold Star Pin on 2.5D Naiwa too!
    ctx.save();
    ctx.translate(pCrown.x + 8 * scale, pCrown.y + 6 * scale);
    ctx.rotate(-0.16 + state.warp.angleX * 0.06);
    ctx.fillStyle = '#be123c';
    ctx.strokeStyle = '#4c0519';
    ctx.lineWidth = 3.5 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56 * scale, 22 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-28 * scale, 2 * scale, 6.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Live2D Parallax Facial Layer
    const headPt = wp(256, 144);
    const hx = headPt.x + state.warp.angleX * 8 * scale;
    const hy = headPt.y + state.warp.angleY * 5 * scale;

    for (const s of [-1, 1]) {
      const ex = hx + s * 36 * scale;
      const ey = hy - 2 * scale;

      ctx.fillStyle = 'rgba(230, 138, 92, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ex + s * 4 * scale, ey + 21 * scale, 14 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const ig = ctx.createRadialGradient(ex, ey + 3 * scale, 2 * scale, ex, ey, 18 * scale);
      ig.addColorStop(0, '#b5deb0');
      ig.addColorStop(0.76, '#76a46d');
      ig.addColorStop(1, '#4f7348');
      ctx.fillStyle = ig;
      ctx.strokeStyle = '#4a371a';
      ctx.lineWidth = 2.6 * scale;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 16.5 * scale, 18 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const px = ex + (-s * 2.5 + state.gazeX * 4.5) * scale;
      const py = ey + state.gazeY * 3.5 * scale;
      ctx.fillStyle = '#111612';
      ctx.beginPath();
      ctx.arc(px, py, 9.5 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px - 3.6 * scale, py - 4.4 * scale, 3.4 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + 3.2 * scale, py + 3.4 * scale, 1.7 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    const mx = hx + state.warp.angleX * 4 * scale;
    const my = hy + 28 * scale;
    ctx.strokeStyle = '#4a371a';
    ctx.lineWidth = 3 * scale;
    if (state.mouthOpen < 0.08) {
      ctx.beginPath();
      ctx.moveTo(mx - 24 * scale, my);
      ctx.quadraticCurveTo(mx, my + 4.5 * scale, mx + 24 * scale, my);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#9f2c34';
      ctx.beginPath();
      ctx.ellipse(mx, my + 7 * scale, 22 * scale, (6 + state.mouthOpen * 15) * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(mx, my + 12 * scale, 13 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Stylized 2.5D Mechanical Pudding Keyboard + RotationDeformer 4-Fingered Olive Hands!
    const kbY = oy + 462 * scale;
    const kbX = width * 0.5;
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 3.5 * scale;
    ctx.beginPath();
    ctx.roundRect(kbX - 186 * scale, kbY, 372 * scale, 96 * scale, 18 * scale);
    ctx.fill();
    ctx.stroke();

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 10; col++) {
        const kx = kbX - 166 * scale + col * 34 * scale;
        const ky = kbY + 12 * scale + row * 26 * scale;
        const isHot = (state.leftKeyActive && col === 3 && row === 1) || (state.rightKeyActive && col === 6 && row === 1);
        ctx.fillStyle = isHot ? '#facc15' : '#fefce8';
        ctx.strokeStyle = isHot ? '#ca8a04' : '#7dd3fc';
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.roundRect(kx, ky + (isHot ? 3 * scale : 0), 28 * scale, 20 * scale, 6 * scale);
        ctx.fill();
        ctx.stroke();
      }
    }

    for (const s of [-1, 1]) {
      const isDown = s < 0 ? state.leftKeyActive : state.rightKeyActive;
      const shPt = wp(256 + s * 84, 242);
      const rot = s * (isDown ? -0.14 : -0.02);
      const wristBase = { x: kbX + s * 64 * scale, y: kbY + (isDown ? 30 : 10) * scale };
      const wrist = evalRotationDeformer(wristBase, shPt, rot);

      const armGrad = ctx.createLinearGradient(shPt.x, shPt.y, wrist.x, wrist.y + 22 * scale);
      armGrad.addColorStop(0, '#f5cc51');
      armGrad.addColorStop(0.54, '#d4aa3e');
      armGrad.addColorStop(0.80, '#786532');
      armGrad.addColorStop(1, '#4a3e1c');

      ctx.strokeStyle = '#523a19';
      ctx.lineWidth = 33 * scale;
      ctx.beginPath();
      ctx.moveTo(shPt.x, shPt.y);
      ctx.quadraticCurveTo(shPt.x + s * 44 * scale, (shPt.y + wrist.y) * 0.5, wrist.x, wrist.y);
      ctx.stroke();

      ctx.strokeStyle = armGrad;
      ctx.lineWidth = 25 * scale;
      ctx.stroke();

      ctx.fillStyle = '#4a3e1c';
      ctx.strokeStyle = '#3b2f13';
      ctx.lineWidth = 2 * scale;
      for (let f = -1.5; f <= 1.5; f += 1) {
        ctx.beginPath();
        ctx.ellipse(wrist.x + f * 7.2 * scale, wrist.y + 13 * scale, 4.4 * scale, 8.5 * scale, f * 0.10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Crisp Floating Badge top-right of 2.5D panel
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(kbX - 58 * scale, kbY - 40 * scale, 116 * scale, 28 * scale, 14 * scale);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = `bold ${Math.round(14 * scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`2.5D · KEY [${state.activeKeyLabel}]`, kbX, kbY - 26 * scale);

    ctx.restore();
  }
}
