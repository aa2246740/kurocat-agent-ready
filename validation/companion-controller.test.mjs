import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vite/package.json'));
const { build } = viteRequire('esbuild');
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/agentCompanion.ts', import.meta.url))],
  bundle: true, platform: 'node', format: 'esm', write: false,
  plugins: [{ name: 'mock-audio', setup(build) {
    build.onResolve({ filter: /^\.\/audio$/ }, () => ({ path: 'audio', namespace: 'test' }));
    build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const catAudio = {}', loader: 'js' }));
  } }],
});
const { AgentCompanionController } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

class FakeNode {
  constructor() {
    this.dataset = {}; this.className = ''; this.textContent = ''; this.children = [];
    this.classes = new Set();
    this.classList = { add: name => this.classes.add(name), remove: name => this.classes.delete(name), contains: name => this.classes.has(name) };
  }
  append(...children) { for (const c of children) { c.parent = this; this.children.push(c); } }
  appendChild(child) { this.append(child); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  querySelectorAll(selector) { return this.children.filter(c => c.className.split(' ').includes(selector.slice(1))); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}
function fixture(run) {
  const originalWindow = globalThis.window, originalDocument = globalThis.document;
  const timers = new Map(); let id = 0;
  globalThis.window = { setTimeout(fn, ms) { timers.set(++id, { fn, ms }); return id; }, clearTimeout(key) { timers.delete(key); } };
  globalThis.document = { createElement: () => new FakeNode() };
  const bubble = new FakeNode();
  const controller = new AgentCompanionController({ bubbleEl: bubble, getTarget: () => null, is3DTarget: () => true, allowSound: () => false });
  try { run(controller, timers, bubble); }
  finally { controller.dispose(); globalThis.window = originalWindow; globalThis.document = originalDocument; }
}

test('passive idle cannot stop an explicit working session or remove its bubble', () => fixture((c, timers, bubble) => {
  c.handleEvent({ kind: 'status', status: 'working', session: 'one', ttlMs: 90000, sound: false });
  assert.equal(c.autoTyping, true); const original = [...timers.entries()].find(([, timer]) => timer.ms === 90000);
  c.setPassiveStatus('idle'); c.clearPassiveStatus();
  assert.equal(c.autoTyping, true); assert.equal(c.getActiveSessionCount(), 1);
  assert.equal(bubble.children.length, 1); assert.equal(timers.get(original[0]), original[1]);
}));

test('passive working preserves an explicit waiting bubble and its TTL', () => fixture((c, timers, bubble) => {
  c.handleEvent({ kind: 'status', status: 'waiting', session: 'one', text: 'Approval needed', ttlMs: 90000, sound: false });
  const original = [...timers.entries()].find(([, timer]) => timer.ms === 90000);
  c.setPassiveStatus('working');
  assert.equal(c.autoTyping, true); assert.equal(c.getActiveSessionCount(), 1);
  assert.match(bubble.children[0].children[0].textContent, /Approval needed/);
  assert.equal(timers.get(original[0]), original[1]);
  c.clearPassiveStatus(); assert.equal(c.autoTyping, false); assert.equal(c.getActiveSessionCount(), 1);
}));

test('privacy stops both sources and restores only currently active work', () => fixture((c, timers, bubble) => {
  c.setPassiveStatus('working'); assert.equal(c.autoTyping, true);
  c.handleEvent({ kind: 'status', status: 'working', session: 'one', ttlMs: 90000, sound: false });
  c.setPrivacyMode(true); assert.equal(c.autoTyping, false); assert(bubble.classList.contains('hidden'));
  c.clearPassiveStatus(); assert.equal(c.autoTyping, false);
  c.setPrivacyMode(false); assert.equal(c.autoTyping, true); assert(!bubble.classList.contains('hidden'));
  c.handleEvent({ kind: 'status', status: 'idle', session: 'one', sound: false });
  assert.equal(c.autoTyping, false);
}));

test('typing by the user postpones passive synthetic input', () => fixture(c => {
  c.setPassiveStatus('working'); c.notifyRealUserInput();
  assert(c.realUserInputUntil >= performance.now() + 2300);
}));
