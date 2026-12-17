// Regenerates the README screenshots from demo mode.
// Needs Node 22+ and Chrome or Edge. Run from the repository root:
//   node tools/screenshots.mjs
// Set CHROME=/path/to/chrome if it isn't found automatically.
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs', 'screenshots');
const PORT = 5179;
const DEBUG_PORT = 9339;
const ORIGIN = `http://localhost:${PORT}`;

const chromeCandidates = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const chromePath = chromeCandidates.find((p) => existsSync(p));
if (!chromePath) throw new Error('Chrome not found. Set CHROME=/path/to/chrome');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- start the demo server and a headless browser -------------------------------------
const server = spawn(process.execPath, [join(root, 'dev-server.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const profile = await mkdtemp(join(tmpdir(), 'seedshelf-shots-'));
const chrome = spawn(chromePath, [
  '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb',
  'about:blank',
], { stdio: 'ignore' });

async function waitFor(url) {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(url); if (r.ok) return r; } catch {}
    await sleep(150);
  }
  throw new Error('Timed out waiting for ' + url);
}
await waitFor(ORIGIN + '/?demo');
await waitFor(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
const target = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();

// ---- minimal Chrome DevTools Protocol client -------------------------------------------
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const listeners = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) listeners.forEach((fn) => fn(msg));
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const once = (method) => new Promise((resolve) => {
  const fn = (m) => { if (m.method === method) { listeners.splice(listeners.indexOf(fn), 1); resolve(m); } };
  listeners.push(fn);
});
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
await send('Page.enable');
await send('Runtime.enable');

async function go(url) {
  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
}

// Runs inside the page: wait for entry animations and every visible image to finish loading.
const SETTLE = `(async () => {
  await new Promise((r) => setTimeout(r, 2400));
  const imgs = [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight);
  await Promise.all(imgs.map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
  for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
  await new Promise((r) => setTimeout(r, 500));
  return imgs.length;
})()`;

// Helpers available to scene scripts.
const HELPERS = `
  window.$card = (title) => [...document.querySelectorAll('.card')].find((c) => c.querySelector('.title').textContent.trim() === title);
  window.$row = (title) => [...document.querySelectorAll('#list-body .lrow')].find((r) => r.querySelector('.r-title').textContent.trim() === title);
  window.$wait = (ms) => new Promise((r) => setTimeout(r, ms));
`;

async function scene({ name, width = 1440, height = 900, scale = 2, mobile = false, settings = {}, path = '/?demo', run = '', format = 'webp' }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  // Fresh settings for every scene.
  await go(ORIGIN + '/login?demo');
  await evaluate(`localStorage.clear();
    localStorage.setItem('shelf.banner.dismissed', '1');
    localStorage.setItem('shelf.settings.v1', ${JSON.stringify(JSON.stringify(settings))});`);
  await go(ORIGIN + path);
  await evaluate(HELPERS);
  await evaluate(SETTLE);
  if (run) { await evaluate(`(async () => { ${run} })()`); await evaluate(SETTLE); }
  const shot = await send('Page.captureScreenshot', { format, quality: format === 'png' ? undefined : 88 });
  const file = join(outDir, `${name}.${format === 'jpeg' ? 'jpg' : format}`);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  console.log('saved', file.replace(root, '.'));
}

await mkdir(outDir, { recursive: true });
try {
  const dark = { theme: 'dark' }, light = { theme: 'light' };

  await scene({ name: 'shelf-dark', settings: dark });
  await scene({ name: 'shelf-light', settings: light });
  await scene({ name: 'list-dark', settings: { ...dark, view: 'list' }, run: `
    for (const t of ['Sintel', 'Tears of Steel', 'Metropolis', 'Agent 327: Operation Barbershop']) $row(t)?.querySelector('input').click();` });
  await scene({ name: 'list-light', settings: { ...light, view: 'list', sort: 'size', desc: true } });
  await scene({ name: 'details-dark', settings: dark, run: `$card('Sintel').click(); await $wait(300);` });
  await scene({ name: 'details-light', settings: light, run: `$card('Night of the Living Dead').click(); await $wait(300);` });
  await scene({ name: 'add-torrent', settings: dark, run: `
    document.getElementById('open-add').click();
    document.getElementById('add-urls').value = 'magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c&dn=Big+Buck+Bunny';
    document.querySelector('#add-form [name=sequential]').checked = true;` });
  await scene({ name: 'settings', settings: dark, run: `document.getElementById('open-settings').click();` });
  await scene({ name: 'problems-filter', settings: { ...dark, filter: 'problems' } });
  await scene({ name: 'shortcuts', settings: light, run: `document.getElementById('open-help').click();` });
  await scene({ name: 'sign-in', settings: dark, path: '/login?demo' });

  const phone = { width: 390, height: 844, scale: 3, mobile: true };
  await scene({ name: 'mobile-shelf', ...phone, settings: dark });
  await scene({ name: 'mobile-list', ...phone, settings: { ...light, view: 'list' }, run: `
    for (const t of ['Sintel', 'Metropolis']) $row(t)?.querySelector('input').click();` });
  await scene({ name: 'mobile-filters', ...phone, settings: dark, run: `document.getElementById('open-filters').click();` });
  await scene({ name: 'mobile-actions', ...phone, settings: dark, run: `$card('Big Buck Bunny').querySelector('.more-btn').click();` });

  // GitHub social preview (Settings > General > Social preview): 1280x640, must stay under 1 MB.
  await scene({ name: 'social-preview', width: 1280, height: 640, scale: 1, settings: dark, format: 'jpeg' });
} finally {
  ws.close();
  chrome.kill();
  server.kill();
  await sleep(500);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
