// Visual bench: several real KuroCatEngine (2D) instances running the cockatiel, one state each.
// npx vite  →  http://localhost:1420/dev/calopsita.html
import { KuroCatEngine } from '../src/catEngine';

type Scene = { title: string; run: (e: KuroCatEngine, t: number) => void; setup?: (e: KuroCatEngine) => void };

const VK_A = 0x41, VK_L = 0x4c, VK_SPACE = 0x20;
const pulse = (e: KuroCatEngine, vk: number, t: number, period: number) => {
  if (t % period < 16) {
    e.onKeyDown(vk, false);
    setTimeout(() => e.onKeyUp(vk), 90);
  }
};

const scenes: Scene[] = [
  { title: 'idle (looking)', run: () => {} },
  { title: 'gaze: mouse at top-left', run: (e) => e.onWindowCursor(-0.6, -0.8, false) },
  { title: 'gaze: mouse at bottom-right', run: (e) => e.onWindowCursor(1.6, 1.4, false) },
  { title: 'typing with both paws', run: (e, t) => { pulse(e, VK_A, t, 240); pulse(e, VK_L, t + 120, 240); } },
  { title: 'tail on key (space)', setup: (e) => { e.setTailKeyConfig('custom', ['space']); e.onKeyDown(VK_SPACE, false); }, run: () => {} },
  { title: 'paw on mouse', run: (e, t) => { if (t % 300 < 16) { e.onMouseDown('left'); setTimeout(() => e.onMouseUp('left'), 120); } } },
  { title: 'mouse: left button held', setup: (e) => e.onMouseDown('left'), run: () => {} },
  { title: 'mouse: right button held', setup: (e) => e.onMouseDown('right'), run: () => {} },
  { title: 'mouse: just moving', run: (e, t) => e.onGlobalMouseMove(0.5 + 0.3 * Math.sin(t / 300), 0.5 + 0.2 * Math.cos(t / 410)) },
  { title: 'password: covers eyes', setup: (e) => e.setPrivacyMode(true), run: () => {} },
  { title: 'petting: happy', run: (e) => e.triggerHappyDemo(3000) },
  { title: 'typing very fast: angry', // eslint-disable-next-line @typescript-eslint/no-explicit-any
    run: (e, t) => { (e as any).dafeiyu.moodTier = 2; pulse(e, VK_A, t, 64); pulse(e, VK_L, t + 32, 64); } },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  { title: 'curious (looking sideways)', run: (e) => { const r = (e as any).dafeiyu; r.curiousUntil = performance.now() + 5000; } },
];

const grid = document.getElementById('grid')!;
const engines: Array<{ e: KuroCatEngine; s: Scene }> = [];
for (const s of scenes) {
  const fig = document.createElement('figure');
  const c = document.createElement('canvas');
  const cap = document.createElement('figcaption');
  cap.textContent = s.title;
  fig.append(c, cap);
  grid.append(fig);
  const e = new KuroCatEngine(c, { embedded: true });
  e.setCatAppearance('calopsita');
  e.start();
  e.resize();
  s.setup?.(e);
  engines.push({ e, s });
}
const t0 = performance.now();
setInterval(() => {
  const t = performance.now() - t0;
  for (const { e, s } of engines) s.run(e, t);
  if (new URLSearchParams(location.search).has('debug')) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = (engines[2].e as any).dafeiyu; const q = (engines[1].e as any).dafeiyu;
    document.title = JSON.stringify({ g1: [q.eyeGazeX.toFixed(1), q.eyeGazeY.toFixed(1)], g2: [r.eyeGazeX.toFixed(1), r.eyeGazeY.toFixed(1)], ph: r.tail.phase.toFixed(2), rx: r.tail.relX | 0, ry: r.tail.relY | 0, held: r.tail.heldVks.size, tx: r.tail.slapTargetX | 0, ty: r.tail.slapTargetY | 0 });
  }
}, 16);
