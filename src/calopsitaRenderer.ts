import { DaFeiYuRenderer, type DaFeiYuLayout } from './dafeiyuRenderer';
import paradaUrl from './assets/calopsita/parada.png';
import digitandoUrl from './assets/calopsita/digitando.png';
import caudaUrl from './assets/calopsita/cauda.png';
import bravaUrl from './assets/calopsita/brava.png';
import senhaUrl from './assets/calopsita/senha.png';
import curiosaUrl from './assets/calopsita/curiosa.png';

/**
 * Plush lutino cockatiel (headset, blue collar with bell) — sprite-based 2D companion.
 *
 * The six sprites were cropped from one reference sheet with the same box, so they are aligned
 * with each other. Behaviour (keys, mouse, tail, password, edge peek, blush) is inherited from the
 * 大肥鱼 renderer; here we only pick the sprite for the current state and draw in code whatever
 * must follow the screen in real time: tail tapping keys, paws on keys/mouse, eyes and blinks.
 *
 * Sprite space: 500×580 px; the top of the reference keyboard is at y=550.
 */

type Pose = 'parada' | 'digitando' | 'cauda' | 'brava' | 'senha' | 'curiosa';

const URLS: Record<Pose, string> = {
  parada: paradaUrl,
  digitando: digitandoUrl,
  cauda: caudaUrl,
  brava: bravaUrl,
  senha: senhaUrl,
  curiosa: curiosaUrl,
};

const SPRITE_W = 500;
const SPRITE_H = 580;
const SPRITE_KB_Y = 550; // keyboard line in the sprite
const SPRITE_CX = 250;
const SCALE = 0.54; // logical px per sprite px (reference keyboard ≈ the app's 65% keyboard)
// Eyes of the "idle" sprite (erased in the PNG; drawn here so they can follow the mouse).
const EYES = [
  { x: 190, y: 335, rx: 22, ry: 26 },
  { x: 291, y: 334, rx: 21, ry: 26 },
];
/** sprite px per inherited gaze unit (which lives in the whale's 224 px space). */
const GAZE_GAIN = 2.0;

const FUR = '#eecc80';
const FUR_LIGHT = '#f8e2a6';
const FUR_DARK = '#d9aa55';
// arm: colours sampled from the sprite fur around the shoulder (slightly lighter, it is in front)
const ARM = '#e6c07c';
const ARM_LIGHT = '#f6dc9e';
const ARM_DARK = '#b98f55';

export class CalopsitaRenderer extends DaFeiYuRenderer {
  private imgs: Record<Pose, HTMLImageElement> | null = null;
  private pose: Pose = 'parada';
  private prevPose: Pose = 'parada';
  private poseAt = 0;
  private nextCuriousAt = performance.now() + 9000 + Math.random() * 6000;
  private curiousUntil = 0;
  /** paw on mouse: position/velocity (spring), how much it is "landed" (0..1) and click press */
  private armCanvas: HTMLCanvasElement | null = null;
  private paw = { x: 0, y: 0, vx: 0, vy: 0, on: 0, press: 0, side: 0, init: false };
  /** paws on keyboard: each one springs to the pressed key on its side and sinks while it is held */
  private keyPaws = [0, 1].map(() => ({ x: 0, y: 0, vx: 0, vy: 0, on: 0, press: 0, tx: 0, ty: 0, hitAt: -1e4, init: false }));

  public override onKeyDown(vk: number, pt: { x: number; y: number }, layout: DaFeiYuLayout, repeat: boolean,
    useTail: boolean): void {
    super.onKeyDown(vk, pt, layout, repeat, useTail);
    if (layout.privacyMode || repeat || useTail) return;
    const now = performance.now();
    const mouseBusy = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    const kp = this.keyPaws[!mouseBusy && pt.x < layout.kbCenterX - 2 ? 0 : 1];
    kp.tx = pt.x;
    kp.ty = pt.y;
    kp.hitAt = now;
  }

  private ensureImgs(): Record<Pose, HTMLImageElement> {
    if (!this.imgs) {
      const out = {} as Record<Pose, HTMLImageElement>;
      for (const k of Object.keys(URLS) as Pose[]) {
        const img = new Image();
        img.decoding = 'async';
        img.src = URLS[k];
        out[k] = img;
      }
      this.imgs = out;
    }
    return this.imgs;
  }

  public releaseSprites(): void {
    if (this.imgs) {
      for (const img of Object.values(this.imgs)) img.src = '';
      this.imgs = null;
    }
  }

  // ---------- geometry ----------
  /** Sprite → world (logical) transform, including breathing, shift and tilt. */
  private frame(now: number, layout: DaFeiYuLayout) {
    const g = this.computeGeom(now, layout);
    const breath = g.charBaseY - (layout.is108 ? 366 : 364);
    const lineY = layout.kbCenterY - layout.kbHeight * 0.36;
    const baseX = g.charCenterX;
    const baseY = lineY + 6 + breath;
    const tilt = this.bodyTilt;
    const toWorld = (sx: number, sy: number) => {
      const lx = (sx - SPRITE_CX) * SCALE;
      const ly = (sy - SPRITE_KB_Y) * SCALE;
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      return { x: baseX + lx * c - ly * s, y: baseY + lx * s + ly * c };
    };
    // the inherited mechanics store the tail tip relative to the whale's tail root
    const baseTail = g.spritePointToWorld(0.56, 0.785);
    const tailTip = { x: baseTail.x + this.tail.relX, y: baseTail.y + this.tail.relY };
    return { baseX, baseY, lineY, tilt, toWorld, tailTip };
  }

  private choosePose(now: number, layout: DaFeiYuLayout): Pose {
    if (layout.privacyMode) return 'senha';
    const tailBusy = this.tail.phase > 0.12 || this.tail.heldVks.size > 0;
    const handsBusy = this.leftHand.heldVks.size > 0 || this.rightHand.heldVks.size > 0;
    const typing = now - this.lastKeyAt < 550 || handsBusy;
    if (tailBusy) return 'cauda';
    if (typing && this.moodTier === 2) return 'brava'; // typing very fast = hitting hard
    if (typing) return 'digitando';
    const mouseMode = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    if (mouseMode) return 'parada';
    // every now and then, while idle, it looks sideways curiously
    if (now > this.nextCuriousAt) {
      this.curiousUntil = now + 2600;
      this.nextCuriousAt = now + 12000 + Math.random() * 9000;
    }
    if (now < this.curiousUntil && layout.petEnergy <= 0.25) return 'curiosa';
    return 'parada';
  }

  // ---------- layer 1: body ----------
  public renderBody(ctx: CanvasRenderingContext2D, now: number, layout: DaFeiYuLayout, peekAmount = 0): void {
    const f = this.frame(now, layout);
    const peekP = Math.max(0, Math.min(1, peekAmount));
    const imgs = this.ensureImgs();

    const want = this.choosePose(now, layout);
    if (want !== this.pose) {
      this.prevPose = this.pose;
      this.pose = want;
      this.poseAt = now;
    }

    // tail behind the body (hidden while peeking from the edge)
    if (peekP <= 0.35) {
      const root = f.toWorld(410, 520);
      ctx.save();
      if (peekP > 0.05) ctx.globalAlpha *= Math.max(0, 1 - (peekP - 0.05) / 0.3);
      this.drawWhaleTail(ctx, root.x, root.y, f.tailTip.x, f.tailTip.y,
        this.tail.phase, this.tail.activeWag, layout.logicalW, 'back');
      ctx.restore();
    }

    ctx.save();
    if (peekP < 0.05) {
      ctx.beginPath();
      ctx.rect(0, 0, layout.logicalW, f.lineY + 2);
      ctx.clip();
    }
    ctx.translate(f.baseX, f.baseY);
    ctx.rotate(f.tilt);
    const happy = !layout.privacyMode && layout.petEnergy > 0.25;
    const hop = happy ? Math.abs(Math.sin(now * 0.012)) * 0.035 : 0;
    ctx.scale(1 + this.bodyBob * 0.022 + hop * 0.4, 1 - this.bodyBob * 0.018 + hop);
    ctx.translate(-SPRITE_CX * SCALE, -SPRITE_KB_Y * SCALE);
    ctx.scale(SCALE, SCALE);

    const fade = Math.min(1, (now - this.poseAt) / 110);
    const prev = imgs[this.prevPose];
    const cur = imgs[this.pose];
    if (fade < 1 && prev.complete && prev.naturalWidth > 0) {
      ctx.globalAlpha = 1 - fade;
      ctx.drawImage(prev, 0, 0, SPRITE_W, SPRITE_H);
    }
    if (cur.complete && cur.naturalWidth > 0) {
      ctx.globalAlpha = fade;
      ctx.drawImage(cur, 0, 0, SPRITE_W, SPRITE_H);
    }
    ctx.globalAlpha = 1;

    // eyes of the "idle" sprite: open following the mouse, or closed (blink / happy)
    if (this.pose === 'parada') {
      const blinking = now < this.blinkUntil;
      ctx.globalAlpha = fade;
      if (blinking || happy) this.drawClosedEyes(ctx, happy);
      else this.drawOpenEyes(ctx);
      ctx.globalAlpha = 1;
    }

    // inherited blush (fast typing / petting): strengthens the cheeks
    if (this.blushLevel > 0.08 && this.pose !== 'senha') {
      for (const ch of [{ x: 150, y: 392 }, { x: 335, y: 392 }]) {
        const r = 34 + this.blushLevel * 10;
        const grad = ctx.createRadialGradient(ch.x, ch.y, 2, ch.x, ch.y, r);
        grad.addColorStop(0, `rgba(255, 70, 90, ${(this.blushLevel * 0.35).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 70, 90, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(ch.x, ch.y, r, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Shiny black button eyes; the button slides toward the cursor and the highlight follows less. */
  private drawOpenEyes(ctx: CanvasRenderingContext2D): void {
    const gx = Math.max(-9, Math.min(9, this.eyeGazeX * GAZE_GAIN));
    const gy = Math.max(-7, Math.min(7, this.eyeGazeY * GAZE_GAIN));
    for (const e of EYES) {
      // soft socket (hides the reconstructed fur behind the eye)
      const sock = ctx.createRadialGradient(e.x, e.y, e.rx * 0.6, e.x, e.y, e.rx + 9);
      sock.addColorStop(0, 'rgba(150, 105, 40, 0.30)');
      sock.addColorStop(1, 'rgba(150, 105, 40, 0)');
      ctx.fillStyle = sock;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 1, e.rx + 9, e.ry + 9, 0, 0, Math.PI * 2);
      ctx.fill();

      const cx = e.x + gx;
      const cy = e.y + gy;
      const body = ctx.createRadialGradient(cx - e.rx * 0.3, cy - e.ry * 0.35, 2, cx, cy, e.ry * 1.05);
      body.addColorStop(0, '#3a3634');
      body.addColorStop(0.55, '#141110');
      body.addColorStop(1, '#050404');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(cx, cy, e.rx, e.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // main highlight (top-right, as in the art) + small reflection
      const hx = cx + 6 + gx * 0.35;
      const hy = cy - 10 + gy * 0.35;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 6.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(cx - 7 + gx * 0.2, cy + 11 + gy * 0.2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Plush eyelids over the button eyes: downward arc (blink) or ^ ^ (happy). */
  private drawClosedEyes(ctx: CanvasRenderingContext2D, happy: boolean): void {
    for (const e of EYES) {
      const grad = ctx.createRadialGradient(e.x - 6, e.y - 8, 2, e.x, e.y, 32);
      grad.addColorStop(0, FUR_LIGHT);
      grad.addColorStop(1, FUR);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, e.rx + 6, e.ry + 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b120c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (happy) ctx.arc(e.x, e.y + 10, 16, Math.PI * 1.15, Math.PI * 1.85);
      else ctx.arc(e.x, e.y - 6, 16, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
    }
  }

  // ---------- tail ----------
  /** Fluffy feather tail replacing the whale tail (same key-tap trajectory). */
  protected drawWhaleTail(ctx: CanvasRenderingContext2D, rootX: number, rootY: number, tipX: number, tipY: number,
    slapPhase: number, wagAngle: number, logicalW: number, layer: 'back' | 'front'): void {
    const rest = Math.max(0, 1 - slapPhase / 0.12);
    if (layer === 'back' && rest > 0) {
      // idle: the tail rests to the right, swaying gently
      const sway = Math.sin(performance.now() * 0.0018) * 5 + wagAngle * 30;
      tipX += (rootX + 70 - tipX) * rest;
      tipY += (rootY + 10 + sway - tipY) * rest;
    }
    const idleCtrlX = rootX + 40;
    const idleCtrlY = rootY - 4;
    const crossLeft = Math.max(0, Math.min(1, (rootX + 24 - tipX) / 145));
    const nearX = Math.min(logicalW - 18, Math.max(rootX + 94, tipX + 42));
    const nearY = Math.min(rootY - 42, (rootY + tipY) * 0.5 - 64);
    const farX = Math.min(logicalW - 16, rootX + 104);
    const farY = Math.max(rootY + 28, tipY - 14);
    const ctrlX = idleCtrlX + (nearX + (farX - nearX) * crossLeft - idleCtrlX) * slapPhase;
    const ctrlY = idleCtrlY + (nearY + (farY - nearY) * crossLeft - idleCtrlY) * slapPhase;

    const t0 = layer === 'front' ? 0.42 : 0;
    const at = (t: number) => {
      const o = 1 - t;
      return { x: o * o * rootX + 2 * o * t * ctrlX + t * t * tipX, y: o * o * rootY + 2 * o * t * ctrlY + t * t * tipY };
    };
    const a = at(t0);
    const m = at((t0 + 1) / 2);
    const sq = this.tail.squash;
    ctx.save();
    if (layer === 'front' && slapPhase > 0.25) {
      ctx.fillStyle = 'rgba(120, 80, 10, 0.16)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 6, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const ang = Math.atan2(tipY - m.y, tipX - m.x) + wagAngle;
    for (const k of [-1, 1, 0]) {
      const spread = k * (11 + sq * 5);
      const nx = -Math.sin(ang) * spread;
      const ny = Math.cos(ang) * spread;
      const shrink = k === 0 ? 1 : 0.84;
      this.fluffyFeather(ctx, a.x, a.y, m.x + nx * 0.5, m.y + ny * 0.5,
        a.x + (tipX - a.x) * shrink + nx, a.y + (tipY - a.y) * shrink + ny, layer === 'front' ? 30 : 34);
    }
    ctx.restore();
  }

  /** Soft feather: tapering body, no hard outline, central sheen (matches the plush look). */
  private fluffyFeather(ctx: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number,
    tx: number, ty: number, w: number): void {
    const steps = 14;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    const mid: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const o = 1 - t;
      const x = o * o * x0 + 2 * o * t * cx + t * t * tx;
      const y = o * o * y0 + 2 * o * t * cy + t * t * ty;
      const dx = 2 * o * (cx - x0) + 2 * t * (tx - cx);
      const dy = 2 * o * (cy - y0) + 2 * t * (ty - cy);
      const l = Math.max(0.001, Math.hypot(dx, dy));
      const r = w * 0.5 * Math.sin(Math.PI * (0.18 + t * 0.82)) * (1 - t * 0.35);
      left.push([x - (dy / l) * r, y + (dx / l) * r]);
      right.push([x + (dy / l) * r, y - (dx / l) * r]);
      mid.push([x, y]);
    }
    ctx.shadowColor = 'rgba(140, 90, 20, 0.25)';
    ctx.shadowBlur = 3;
    const grad = ctx.createLinearGradient(x0, y0, tx, ty);
    grad.addColorStop(0, FUR_DARK);
    grad.addColorStop(0.5, FUR);
    grad.addColorStop(1, FUR_LIGHT);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    mid.slice(1, -2).forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
  }

  // ---------- layer 2: above the keyboard ----------
  public renderForeground(ctx: CanvasRenderingContext2D, dt: number, now: number, layout: DaFeiYuLayout): void {
    const f = this.frame(now, layout);

    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = rp.life * 0.8;
      ctx.strokeStyle = FUR_DARK;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // tail: front half, only while tapping a key
    if (this.tail.phase > 0.12) {
      const root = f.toWorld(410, 520);
      this.drawWhaleTail(ctx, root.x, root.y, f.tailTip.x, f.tailTip.y,
        this.tail.phase, this.tail.activeWag, layout.logicalW, 'front');
    }

    // left paw on the mouse, plus both paws on the pressed keys
    this.updateAndDrawMousePaw(ctx, dt, now, layout, f);
    this.updateAndDrawKeyPaws(ctx, dt, now, layout, f);

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '14px sans-serif';
      ctx.fillText(p.kind === 'heart' ? '💛' : '🪶', p.x, p.y);
      ctx.restore();
    }
  }

  /**
   * Paw that springs to the mini mouse: leaves the body in an arc (lifts and lands),
   * follows the mouse with a slight lag, sinks on click and leans toward the pressed button.
   */
  private updateAndDrawMousePaw(ctx: CanvasRenderingContext2D, dt: number, now: number, layout: DaFeiYuLayout,
    f: { toWorld: (x: number, y: number) => { x: number; y: number } }): void {
    const mouseMode = !layout.privacyMode && this.pose === 'parada' &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);
    const sh = f.toWorld(128, 478); // shoulder: inside the body (the arm root is faded out)
    const rest = f.toWorld(112, 540); // paw tucked against the body
    const mcx = layout.mouseCX ?? layout.mouseBtnX;
    const mcy = layout.mouseCY ?? layout.mouseBtnY + 10;
    const P = this.paw;
    if (!P.init) Object.assign(P, { x: rest.x, y: rest.y, init: true });

    // land/retract: "on" eases up and down; drives the arc and the opacity
    P.on += ((mouseMode ? 1 : 0) - P.on) * (1 - Math.exp(-(mouseMode ? 9 : 6) * dt));
    const clicking = layout.mouseLeft || layout.mouseRight;
    P.press += ((clicking ? 1 : 0) - P.press) * (1 - Math.exp(-(clicking ? 40 : 16) * dt));
    const sideT = layout.mouseLeft ? -1 : layout.mouseRight ? 1 : 0;
    P.side += (sideT - P.side) * (1 - Math.exp(-18 * dt));

    // target: on top of the mouse body (slightly above center), sinking on click
    const onX = mcx + P.side * 4.5;
    const onY = mcy - 7 + P.press * 2.6;
    const breathe = Math.sin(now * 0.0021) * 0.6 * P.on;
    const tx = rest.x + (onX - rest.x) * P.on;
    const ty = rest.y + (onY - rest.y) * P.on + breathe - Math.sin(Math.PI * P.on) * 9; // arc
    // damped spring (small lag and settling while dragging the mouse)
    const k = 260;
    const c = 2 * Math.sqrt(k) * 0.78;
    const step = Math.min(dt, 1 / 30);
    P.vx += ((tx - P.x) * k - P.vx * c) * step;
    P.vy += ((ty - P.y) * k - P.vy * c) * step;
    P.x += P.vx * step;
    P.y += P.vy * step;

    if (P.on < 0.04) return;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, P.on * 1.6);
    const speed = Math.hypot(P.vx, P.vy);
    this.drawPlushArm(ctx, sh.x, sh.y, P.x, P.y, P.press, P.side, Math.min(1, speed / 220), P.on);
    ctx.restore();
  }

  /** Two paws that land on the actual pressed key and sink with it (above the keyboard). */
  private updateAndDrawKeyPaws(ctx: CanvasRenderingContext2D, dt: number, now: number, layout: DaFeiYuLayout,
    f: { toWorld: (x: number, y: number) => { x: number; y: number } }): void {
    const typing = !layout.privacyMode && (this.pose === 'digitando' || this.pose === 'brava');
    const held = [this.leftHand.heldVks.size > 0, this.rightHand.heldVks.size > 0];
    const step = Math.min(dt, 1 / 30);
    for (let i = 0; i < 2; i++) {
      const kp = this.keyPaws[i];
      const sh = f.toWorld(i === 0 ? 128 : 2 * SPRITE_CX - 128, 478);
      const rest = f.toWorld(i === 0 ? 112 : 2 * SPRITE_CX - 112, 540);
      // no recent key on that side: the paw hovers over the home row on its own side
      const home = { x: layout.kbCenterX + (i === 0 ? -1 : 1) * layout.kbWidth * 0.17, y: layout.kbCenterY };
      if (!kp.init) Object.assign(kp, { x: rest.x, y: rest.y, tx: home.x, ty: home.y, init: true });
      const recent = now - kp.hitAt < 900;
      kp.on += ((typing ? 1 : 0) - kp.on) * (1 - Math.exp(-(typing ? 14 : 6) * dt));
      const down = held[i] || now - kp.hitAt < 110;
      kp.press += ((down ? 1 : 0) - kp.press) * (1 - Math.exp(-(down ? 45 : 14) * dt));
      const gx = recent ? kp.tx : home.x;
      const gy = (recent ? kp.ty : home.y) - 6 + kp.press * 4; // fingertips on the key; sinks on press
      const lift = (1 - kp.press) * (recent ? 3 : 1.5) * Math.abs(Math.sin(now * 0.02 + i * 1.7)); // bounces between keys
      const tx = rest.x + (gx - rest.x) * kp.on;
      const ty = rest.y + (gy - lift - rest.y) * kp.on - Math.sin(Math.PI * kp.on) * 8;
      const k = 900;
      const c = 2 * Math.sqrt(k) * 0.8;
      const sub = Math.max(1, Math.ceil(step / (1 / 240))); // stiff spring: substeps keep it stable
      for (let j = 0; j < sub; j++) {
        const h = step / sub;
        kp.vx += ((tx - kp.x) * k - kp.vx * c) * h;
        kp.vy += ((ty - kp.y) * k - kp.vy * c) * h;
        kp.x += kp.vx * h;
        kp.y += kp.vy * h;
      }
      if (kp.on < 0.04) continue;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, kp.on * 1.6);
      this.drawPlushArm(ctx, sh.x, sh.y, kp.x, kp.y, kp.press, 0, Math.min(1, Math.hypot(kp.vx, kp.vy) / 400), kp.on);
      ctx.restore();
    }
  }

  /** Plush arm: smooth tube growing out of the body (faded root), fuzz along the edge and a little paw. */
  private drawPlushArm(ctx: CanvasRenderingContext2D, sx: number, sy: number, px: number, py: number,
    press: number, side: number, motion: number, on: number): void {
    const dx = px - sx;
    const dy = py - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    // elbow drops outward and down; more when the arm is short (bent) or moving
    const sag = 5 + Math.max(0, 1 - len / 70) * 9 + motion * 4;
    const cx = (sx + px) / 2 - nx * sag;
    const cy = (sy + py) / 2 - ny * sag + 3;

    // contact shadow on the mouse (drawn directly on the main canvas)
    if (on > 0.6) {
      ctx.save();
      ctx.globalAlpha *= (on - 0.6) / 0.4;
      const sg = ctx.createRadialGradient(px, py + 7, 1, px, py + 7, 16);
      sg.addColorStop(0, `rgba(90, 60, 20, ${(0.24 + press * 0.12).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(90, 60, 20, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(px, py + 7, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // draw on an offscreen canvas so the root can be faded (the arm "comes out" of the body)
    const tr = ctx.getTransform();
    const res = Math.max(1, Math.min(4, Math.hypot(tr.a, tr.b)));
    const pad = 20;
    const minX = Math.min(sx, cx, px) - pad;
    const minY = Math.min(sy, cy, py) - pad;
    const maxX = Math.max(sx, cx, px) + pad;
    const maxY = Math.max(sy, cy, py) + pad;
    const w = Math.ceil((maxX - minX) * res);
    const h = Math.ceil((maxY - minY) * res);
    if (!this.armCanvas) this.armCanvas = document.createElement('canvas');
    const cv = this.armCanvas;
    if (cv.width < w || cv.height < h) {
      cv.width = Math.max(cv.width, w);
      cv.height = Math.max(cv.height, h);
    }
    const o = cv.getContext('2d');
    if (!o) return;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, w, h);
    o.setTransform(res, 0, 0, res, -minX * res, -minY * res);

    // tube outline along the curve
    const n = 18;
    const L: Array<[number, number]> = [];
    const R: Array<[number, number]> = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const q = 1 - t;
      const x = q * q * sx + 2 * q * t * cx + t * t * px;
      const y = q * q * sy + 2 * q * t * cy + t * t * py;
      const tx = 2 * q * (cx - sx) + 2 * t * (px - cx);
      const ty = 2 * q * (cy - sy) + 2 * t * (py - cy);
      const tl = Math.max(0.001, Math.hypot(tx, ty));
      const r = 10.5 - t * 2.6;
      L.push([x - (ty / tl) * r, y + (tx / tl) * r]);
      R.push([x + (ty / tl) * r, y - (tx / tl) * r]);
    }
    // which side is on top (receives light)
    const upIsL = L[n >> 1][1] < R[n >> 1][1];
    const up = upIsL ? L : R;
    const down = upIsL ? R : L;
    const mid = [(L[n >> 1][0] + R[n >> 1][0]) / 2, (L[n >> 1][1] + R[n >> 1][1]) / 2];
    const g = o.createLinearGradient(up[n >> 1][0], up[n >> 1][1] - 2, down[n >> 1][0], down[n >> 1][1] + 2);
    g.addColorStop(0, ARM_LIGHT);
    g.addColorStop(0.45, ARM);
    g.addColorStop(1, ARM_DARK);
    o.fillStyle = g;
    o.beginPath();
    o.moveTo(L[0][0], L[0][1]);
    for (const pt of L) o.lineTo(pt[0], pt[1]);
    // rounded tip at the wrist
    o.arc(px, py, Math.hypot(L[n][0] - px, L[n][1] - py), Math.atan2(L[n][1] - py, L[n][0] - px),
      Math.atan2(R[n][1] - py, R[n][0] - px), false);
    for (let i = n; i >= 0; i--) o.lineTo(R[i][0], R[i][1]);
    o.closePath();
    o.fill();

    // fuzz: short strokes off the edge (light on top, dark below)
    o.lineCap = 'round';
    o.lineWidth = 1.15;
    const fuzz = (edge: Array<[number, number]>, other: Array<[number, number]>, color: string) => {
      o.strokeStyle = color;
      o.beginPath();
      for (let i = 1; i < edge.length; i++) {
        for (let k = 0; k < 2; k++) {
          const t = k / 2;
          const ex = edge[i - 1][0] + (edge[i][0] - edge[i - 1][0]) * t;
          const ey = edge[i - 1][1] + (edge[i][1] - edge[i - 1][1]) * t;
          const ox = other[i][0] - edge[i][0];
          const oy = other[i][1] - edge[i][1];
          const ol = Math.max(0.001, Math.hypot(ox, oy));
          const j = Math.sin(i * 12.9898 + k * 78.233) * 0.5 + 0.5;
          const l = 1.4 + j * 1.6;
          o.moveTo(ex + (ox / ol) * 1.2, ey + (oy / ol) * 1.2);
          o.lineTo(ex - (ox / ol) * l + (j - 0.5) * 1.2, ey - (oy / ol) * l);
        }
      }
      o.stroke();
    };
    fuzz(up, down, ARM_LIGHT);
    fuzz(down, up, ARM_DARK);
    // soft sheen along the back
    o.strokeStyle = 'rgba(255, 246, 214, 0.55)';
    o.lineWidth = 2.2;
    o.beginPath();
    for (let i = 3; i <= n - 2; i++) {
      const x = up[i][0] * 0.62 + down[i][0] * 0.38;
      const y = up[i][1] * 0.62 + down[i][1] * 0.38;
      if (i === 3) o.moveTo(x, y);
      else o.lineTo(x, y);
    }
    o.stroke();

    // faded root: the arm fades into the body
    o.globalCompositeOperation = 'destination-in';
    const fade = o.createLinearGradient(sx, sy, sx + dx * 0.42, sy + dy * 0.42);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    o.fillStyle = fade;
    o.fillRect(minX, minY, maxX - minX, maxY - minY);
    o.globalCompositeOperation = 'source-over';

    // little paw (not faded)
    this.drawPlushHand(o, px, py, Math.atan2(py - cy, px - cx), press, side);
    void mid;

    ctx.drawImage(cv, 0, 0, w, h, minX, minY, w / res, h / res);
  }

  /** Plush paw with three feather tips; squashes on click and the tip over the pressed button dips. */
  private drawPlushHand(o: CanvasRenderingContext2D, px: number, py: number, ang: number, press: number,
    side: number): void {
    o.save();
    o.translate(px, py);
    o.rotate(ang * 0.22 + side * 0.16);
    o.scale(1 + press * 0.08, 1 - press * 0.14);
    const hw = 12.5;
    const hh = 10;
    o.shadowColor = 'rgba(110, 70, 20, 0.32)';
    o.shadowBlur = 3;
    o.shadowOffsetY = 1.5;
    for (let i = -1; i <= 1; i++) {
      const tap = press * Math.max(0, 1 - Math.abs(i - side)) * 2.4;
      const fx = i * 6.3;
      const fy = hh - 2.5 + (i === 0 ? 1.6 : 0) + tap;
      const fg = o.createRadialGradient(fx - 1.5, fy - 2.2, 0.5, fx, fy, 5.4);
      fg.addColorStop(0, ARM_LIGHT);
      fg.addColorStop(1, ARM_DARK);
      o.fillStyle = fg;
      o.beginPath();
      o.ellipse(fx, fy, 4.8, 4.4, 0, 0, Math.PI * 2);
      o.fill();
    }
    const hg = o.createRadialGradient(-4, -5, 1, 0, 0, hw * 1.15);
    hg.addColorStop(0, '#fbe7b4');
    hg.addColorStop(0.55, ARM_LIGHT);
    hg.addColorStop(1, ARM);
    o.fillStyle = hg;
    o.beginPath();
    o.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    o.fill();
    o.shadowColor = 'transparent';
    // creases between the tips and fuzz on the back
    o.strokeStyle = 'rgba(150, 105, 50, 0.45)';
    o.lineWidth = 1;
    o.lineCap = 'round';
    for (const x of [-3.2, 3.2]) {
      o.beginPath();
      o.moveTo(x, hh - 5);
      o.lineTo(x * 1.05, hh - 1.5);
      o.stroke();
    }
    o.strokeStyle = 'rgba(255, 250, 225, 0.8)';
    o.lineWidth = 1.1;
    for (const [x0, y0, x1, y1] of [[-7, -4, -3.5, -6.5], [-1.5, -6.5, 2, -8], [3.5, -5, 7, -6]]) {
      o.beginPath();
      o.moveTo(x0, y0);
      o.lineTo(x1, y1);
      o.stroke();
    }
    o.restore();
  }

  /** Fluffy little wing from the shoulder to a point, with feather tips. */
  private drawWing(ctx: CanvasRenderingContext2D, sx: number, sy: number, x: number, y: number): void {
    const dx = x - sx;
    const dy = y - sy;
    const len = Math.min(Math.hypot(dx, dy), 92);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.shadowColor = 'rgba(140, 90, 20, 0.28)';
    ctx.shadowBlur = 4;
    const grad = ctx.createLinearGradient(0, -12, 0, 12);
    grad.addColorStop(0, FUR_LIGHT);
    grad.addColorStop(1, FUR_DARK);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.quadraticCurveTo(len * 0.55, -15, len, -7);
    // feather tips at the end
    for (let i = 0; i < 4; i++) {
      const yy = -7 + i * 4.6;
      ctx.quadraticCurveTo(len + 9, yy + 1.2, len, yy + 2.3);
    }
    ctx.quadraticCurveTo(len * 0.55, 15, 0, 13);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 245, 210, 0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(6, -2);
    ctx.quadraticCurveTo(len * 0.5, -4, len - 4, -1);
    ctx.stroke();
    ctx.restore();
  }

  public renderEdgePeekHands(ctx: CanvasRenderingContext2D, edgeX: number, midY: number, isLeft: boolean,
    peekP: number, now: number): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;
    const dir = isLeft ? 1 : -1;
    const slide = (1 - Math.min(1, peekP)) * 24;
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      const ax = edgeX - dir * slide;
      this.drawWing(ctx, ax - dir * 18, py, ax + dir * 16, py);
    }
    ctx.restore();
  }
}
