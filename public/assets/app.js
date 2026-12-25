import { api, AuthError, DEMO } from './api.js';
import { parseName, KIND_LABEL } from './titles.js';
import * as posters from './posters.js';
import { icon } from './icons.js';

const APP = 'SeedShelf';

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
function bytes(n) {
  if (!n || n < 0) return '0 B';
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), UNITS.length - 1);
  const v = n / 1024 ** i;
  return `${i === 0 || v >= 100 ? v.toFixed(0) : v.toFixed(1)} ${UNITS[i]}`;
}
const speed = (n) => (n > 0 ? bytes(n) + '/s' : '');
function eta(s) {
  if (s == null || s < 0 || s >= 8640000) return '';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}
const when = (ts) => (ts > 0 ? new Date(ts * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const pct = (p) => (p >= 1 ? '100%' : `${(Math.floor((p || 0) * 1000) / 10).toFixed(1)}%`);
function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }
function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]:empty')) el.innerHTML = icon(el.dataset.icon);
}
function hue(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % 360;
}
function shortPath(p) {
  if (!p) return '—';
  const parts = p.split(/[\\/]+/).filter(Boolean);
  if (parts.length <= 3) return p;
  const sep = p.includes('\\') ? '\\' : '/';
  return '…' + sep + parts.slice(-2).join(sep);
}
function trackerHost(url) {
  if (!url) return '—';
  try { return new URL(url).host || url; } catch { return url; }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    // Clipboard API needs https or localhost; fall back for plain-http LAN access.
    const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    host.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}

/* ---------- sorting ---------- */
const TONE_ORDER = { err: 0, dl: 1, meta: 2, check: 3, stall: 4, queue: 5, seed: 6, 'seed-idle': 7, done: 8, stop: 9 };
const SORTS = {
  added: { label: 'Date added', desc: true, val: (t) => t.added_on || 0 },
  name: { label: 'Name', desc: false, text: true, val: (t) => displayTitle(t) },
  state: { label: 'Status', desc: false, val: (t) => TONE_ORDER[stateOf(t)[1]] ?? 9 },
  progress: { label: 'Progress', desc: true, val: (t) => t.progress || 0 },
  dlspeed: { label: 'Download speed', desc: true, val: (t) => t.dlspeed || 0 },
  upspeed: { label: 'Upload speed', desc: true, val: (t) => t.upspeed || 0 },
  eta: { label: 'Time left', desc: false, val: (t) => (t.progress < 1 && t.dlspeed > 0 && t.eta < 8640000 ? t.eta : Infinity) },
  size: { label: 'Size', desc: true, val: (t) => t.size || 0 },
  ratio: { label: 'Ratio', desc: true, val: (t) => t.ratio || 0 },
  queue: { label: 'Queue position', desc: false, val: (t) => (t.priority > 0 ? t.priority : Infinity) },
  avail: { label: 'Availability', desc: true, val: (t) => (t.progress < 1 && t.availability >= 0 ? t.availability : -1) },
};

/* ---------- settings ---------- */
const SETTINGS_KEY = 'shelf.settings.v1';
const DEFAULTS = { tmdbKey: '', posters: true, size: 'm', interval: 1500, sort: 'added', desc: true, filter: 'all', category: '__all', view: 'shelf', theme: 'dark' };
const settings = {
  ...DEFAULTS,
  ...(() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; } })(),
};
// Filters were renamed when the tabs became mutually exclusive.
settings.filter = { completed: 'all', stopped: 'paused', error: 'problems' }[settings.filter] || settings.filter;
if (!SORTS[settings.sort]) settings.sort = 'added';
if (typeof settings.desc !== 'boolean') settings.desc = SORTS[settings.sort].desc;
if (!['system', 'light', 'dark'].includes(settings.theme)) settings.theme = 'dark';
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {} };

/* ---------- state ---------- */
const torrents = new Map();
let categories = {};
const server = {};
let rid = 0;
let openHash = null;
let pollTimer = 0;
let ticks = 0;
let currentList = [];
const cards = new Map();
const rows = new Map();
const selected = new Set();
let anchor = null;

const STATES = {
  downloading: ['Downloading', 'dl'], forcedDL: ['Downloading · forced', 'dl'],
  metaDL: ['Fetching metadata', 'meta'], forcedMetaDL: ['Fetching metadata', 'meta'],
  stalledDL: ['Stalled', 'stall'], queuedDL: ['Queued', 'queue'], queuedUP: ['Queued', 'queue'],
  checkingDL: ['Checking', 'check'], checkingUP: ['Checking', 'check'], checkingResumeData: ['Checking', 'check'],
  allocating: ['Allocating', 'check'], moving: ['Moving', 'check'],
  uploading: ['Seeding', 'seed'], forcedUP: ['Seeding · forced', 'seed'], stalledUP: ['Seeding', 'seed-idle'],
  pausedDL: ['Paused', 'stop'], stoppedDL: ['Paused', 'stop'],
  pausedUP: ['Paused', 'done'], stoppedUP: ['Paused', 'done'],
  error: ['Error', 'err'], missingFiles: ['Missing files', 'err'], unknown: ['Unknown', 'stop'],
};
const TONE_VAR = { dl: 'violet', meta: 'sky', seed: 'green', 'seed-idle': 'green', done: 'green', stall: 'amber', queue: 'amber', check: 'amber', stop: 'grey', err: 'red' };
const stateOf = (t) => STATES[t.state] || ['Unknown', 'stop'];
const isStopped = (t) => /^(paused|stopped)/.test(t.state);
const isProblem = (t) => t.state === 'error' || t.state === 'missingFiles';

// Every torrent lives in exactly one group, so the tabs never overlap.
function groupOf(t) {
  if (isProblem(t)) return 'problems';
  if (isStopped(t)) return 'paused';
  return t.progress >= 1 ? 'seeding' : 'downloading';
}
const FILTERS = ['all', 'downloading', 'seeding', 'paused', 'problems'];
const FILTER_LABEL = { all: 'All', downloading: 'Downloading', seeding: 'Seeding', paused: 'Paused', problems: 'Problems' };

/* ---------- poster resolution ---------- */
function artFor(t) {
  if (!settings.posters) return null;
  const m = posters.posterFor(t);
  return m && m.poster ? m : null;
}
function displayTitle(t) {
  const m = settings.posters ? posters.posterFor(t) : null;
  const p = parseName(t.name, t.content_path);
  return m?.title || p.title || t.name;
}
function coverHTML(t, p) {
  const h = hue(t.hash || t.name);
  return `<div class="cover" style="--h:${h};--h2:${(h + 48) % 360}">
    <span class="cover-kind">${icon(p.kind, 13)}${esc(KIND_LABEL[p.kind])}${p.year ? ' · ' + p.year : ''}</span>
    <h3 class="cover-title">${esc(p.title || t.name)}</h3>
    <span class="cover-glyph">${icon(p.kind, 120)}</span>
  </div>`;
}
function metaBits(t, p, art) {
  const year = art?.year || p.year;
  if (p.kind === 'tv' && p.season != null) return `S${String(p.season).padStart(2, '0')}${p.episode != null ? 'E' + String(p.episode).padStart(2, '0') : ''}`;
  if (p.kind === 'tv' && p.episode != null) return `Episode ${p.episode}`;
  return year ? String(year) : KIND_LABEL[p.kind];
}

/* ---------- cards (shelf view) ---------- */
const grid = $('#grid');

function createCard(t) {
  const el = document.createElement('article');
  el.className = 'card';
  el.tabIndex = 0;
  el.dataset.hash = t.hash;
  el.innerHTML = `<div class="card-core">
      <div class="art"></div>
      <div class="scrim"></div>
      <span class="chip"></span>
      <div class="quick">
        <button type="button" class="toggle-run" aria-label="Pause"></button>
        <button type="button" class="del" aria-label="Remove">${icon('trash', 15)}</button>
      </div>
      <button type="button" class="more-btn" aria-label="Actions">${icon('more', 18)}</button>
      <div class="info">
        <h3 class="title"></h3>
        <p class="sub"></p>
        <div class="bar"><i></i></div>
        <div class="stats"><span class="pct"></span><span class="spd"></span><span class="eta"></span></div>
      </div>
    </div>`;
  el._ = {
    art: $('.art', el), chip: $('.chip', el), title: $('.title', el), sub: $('.sub', el),
    bar: $('.bar i', el), pct: $('.pct', el), spd: $('.spd', el), eta: $('.eta', el), run: $('.toggle-run', el),
    artKey: null, runIcon: null,
  };
  cards.set(t.hash, el);
  return el;
}

function updateCard(el, t) {
  const r = el._;
  const p = parseName(t.name, t.content_path);
  const art = artFor(t);
  const [label, tone] = stateOf(t);

  const artKey = art ? 'img:' + art.poster + settings.size : 'cover:' + p.title + p.kind;
  if (r.artKey !== artKey) {
    r.artKey = artKey;
    el.classList.toggle('is-cover', !art);
    if (art) {
      r.art.innerHTML = '';
      const img = new Image();
      img.className = 'poster-img';
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      img.onload = () => img.classList.add('loaded');
      img.onerror = () => { el.classList.add('is-cover'); r.art.innerHTML = coverHTML(t, p); };
      img.src = posters.imgUrl(art.poster, settings.size === 'l' ? 'w500' : 'w342');
      r.art.appendChild(img);
    } else {
      r.art.innerHTML = coverHTML(t, p);
    }
  }

  if (el.dataset.tone !== tone) el.dataset.tone = tone;
  setText(r.chip, label);
  const title = displayTitle(t);
  setText(r.title, title);
  el.setAttribute('aria-label', `${title}, ${label}, ${pct(t.progress)}`);
  setText(r.sub, `${metaBits(t, p, art)} · ${t.size > 0 ? bytes(t.size) : '—'}`);
  r.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, t.progress || 0))})`;

  const done = t.progress >= 1;
  setText(r.pct, done ? `Ratio ${(t.ratio || 0).toFixed(2)}` : pct(t.progress));
  setText(r.spd, done ? (t.upspeed > 0 ? '↑ ' + speed(t.upspeed) : '') : (t.dlspeed > 0 ? '↓ ' + speed(t.dlspeed) : ''));
  setText(r.eta, done ? '' : (t.dlspeed > 0 ? eta(t.eta) : ''));

  const stopped = isStopped(t);
  const runIcon = stopped ? 'play' : 'pause';
  if (r.runIcon !== runIcon) {
    r.runIcon = runIcon;
    r.run.innerHTML = icon(runIcon, 15);
    r.run.setAttribute('aria-label', stopped ? 'Resume' : 'Pause');
  }
}

function renderCards(list) {
  const keep = new Set();
  let fresh = 0;
  list.forEach((t, i) => {
    let el = cards.get(t.hash);
    const isNew = !el;
    if (isNew) el = createCard(t);
    updateCard(el, t);
    keep.add(el);
    if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i] || null);
    if (isNew) {
      el.style.setProperty('--i', Math.min(fresh++, 24));
      el.classList.add('enter');
      el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
    }
  });
  for (const el of [...grid.children]) if (!keep.has(el)) el.remove();
}

/* ---------- rows (list view) ---------- */
const listBody = $('#list-body');
const COLUMNS = [
  { key: 'name', label: 'Name', cls: 'c-name' },
  { key: 'state', label: 'Status', cls: 'c-state' },
  { key: 'progress', label: 'Progress', cls: 'c-prog' },
  { key: 'dlspeed', label: 'Down', cls: 'c-num c-dl' },
  { key: 'upspeed', label: 'Up', cls: 'c-num c-ul' },
  { key: 'eta', label: 'ETA', cls: 'c-num c-eta' },
  { key: 'size', label: 'Size', cls: 'c-num c-size' },
  { key: 'ratio', label: 'Ratio', cls: 'c-num c-ratio' },
  { key: 'queue', label: 'Queue', cls: 'c-num c-queue' },
  { key: 'avail', label: 'Avail.', cls: 'c-num c-avail' },
];

function buildListHead() {
  $('#list-head').innerHTML =
    `<span class="c-check" role="columnheader"><label class="check"><input type="checkbox" id="select-all" aria-label="Select everything shown"><span></span></label></span>` +
    COLUMNS.map((c) => `<span class="${c.cls}" role="columnheader" data-col="${c.key}"><button type="button" data-sort="${c.key}">${c.label}<span class="sort-ind"></span></button></span>`).join('') +
    `<span class="c-more" role="columnheader"><span class="sr-only">Actions</span></span>`;
}

function syncListHead() {
  for (const h of $$('#list-head [data-col]')) {
    const on = h.dataset.col === settings.sort;
    h.setAttribute('aria-sort', on ? (settings.desc ? 'descending' : 'ascending') : 'none');
    h.classList.toggle('sorted', on);
    const ind = $('.sort-ind', h);
    const want = on ? (settings.desc ? 'chevDown' : 'chevUp') : '';
    if (ind.dataset.v !== want) { ind.dataset.v = want; ind.innerHTML = want ? icon(want, 13) : ''; }
  }
}

function createRow(t) {
  const el = document.createElement('div');
  el.className = 'lrow';
  el.setAttribute('role', 'row');
  el.tabIndex = 0;
  el.dataset.hash = t.hash;
  el.innerHTML = `
    <span class="c-check" role="cell"><label class="check"><input type="checkbox"><span></span></label></span>
    <span class="c-name" role="cell"><span class="thumb"></span><span class="nm"><span class="r-title"></span><span class="r-sub"></span><span class="r-mline"></span></span></span>
    <span class="c-state" role="cell"><span class="pill"></span></span>
    <span class="c-prog" role="cell"><span class="bar"><i></i></span><span class="r-pct"></span></span>
    <span class="c-num c-dl" role="cell"></span>
    <span class="c-num c-ul" role="cell"></span>
    <span class="c-num c-eta" role="cell"></span>
    <span class="c-num c-size" role="cell"></span>
    <span class="c-num c-ratio" role="cell"></span>
    <span class="c-num c-queue" role="cell"></span>
    <span class="c-num c-avail" role="cell"></span>
    <span class="c-more" role="cell"><button type="button" class="row-more" aria-label="Actions">${icon('more', 18)}</button></span>`;
  el._ = {
    cb: $('.check input', el), thumb: $('.thumb', el), title: $('.r-title', el), sub: $('.r-sub', el), mline: $('.r-mline', el),
    pill: $('.pill', el), bar: $('.bar i', el), pct: $('.r-pct', el),
    dl: $('.c-dl', el), ul: $('.c-ul', el), eta: $('.c-eta', el), size: $('.c-size', el),
    ratio: $('.c-ratio', el), queue: $('.c-queue', el), avail: $('.c-avail', el), thumbKey: null,
  };
  rows.set(t.hash, el);
  return el;
}

function num(el, text, on) {
  setText(el, text);
  el.classList.toggle('on', !!on);
}

function updateRow(el, t) {
  const r = el._;
  const p = parseName(t.name, t.content_path);
  const art = artFor(t);
  const [label, tone] = stateOf(t);
  const g = groupOf(t);

  const thumbKey = art ? 'img:' + art.poster : 'k:' + p.kind;
  if (r.thumbKey !== thumbKey) {
    r.thumbKey = thumbKey;
    r.thumb.classList.toggle('mini', !art);
    r.thumb.style.setProperty('--h', hue(t.hash));
    r.thumb.innerHTML = art
      ? `<img src="${posters.imgUrl(art.poster, 'w92')}" alt="" loading="lazy" decoding="async">`
      : icon(p.kind, 15);
  }

  if (el.dataset.tone !== tone) el.dataset.tone = tone;
  const title = displayTitle(t);
  setText(r.title, title);
  if (r.title.title !== t.name) r.title.title = t.name;
  const mb = metaBits(t, p, art);
  setText(r.sub, [mb, t.category && t.category !== mb ? t.category : ''].filter(Boolean).join(' · '));
  setText(r.pill, label);
  r.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, t.progress || 0))})`;
  setText(r.pct, pct(t.progress));

  const dlOn = t.dlspeed > 0, ulOn = t.upspeed > 0;
  num(r.dl, dlOn ? speed(t.dlspeed) : '—', dlOn);
  num(r.ul, ulOn ? speed(t.upspeed) : '—', ulOn);
  num(r.eta, g === 'downloading' && dlOn ? eta(t.eta) || '∞' : '—', g === 'downloading' && dlOn);
  num(r.size, t.size > 0 ? bytes(t.size) : '—', false);
  num(r.ratio, (t.ratio || 0).toFixed(2), false);
  num(r.queue, t.priority > 0 ? '#' + t.priority : '—', false);
  num(r.avail, t.progress < 1 && t.availability >= 0 ? t.availability.toFixed(2) : '—', false);

  const mbits = [label, pct(t.progress)];
  if (dlOn) mbits.push('↓ ' + speed(t.dlspeed));
  else if (ulOn) mbits.push('↑ ' + speed(t.upspeed));
  setText(r.mline, mbits.join(' · '));
  el.setAttribute('aria-label', `${title}, ${label}, ${pct(t.progress)}`);
}

function renderRows(list) {
  const keep = new Set();
  list.forEach((t, i) => {
    let el = rows.get(t.hash);
    if (!el) el = createRow(t);
    updateRow(el, t);
    keep.add(el);
    if (listBody.children[i] !== el) listBody.insertBefore(el, listBody.children[i] || null);
  });
  for (const el of [...listBody.children]) if (!keep.has(el)) el.remove();
  syncListHead();
}

/* ---------- selection ---------- */
function selectRange(toHash) {
  const order = currentList.map((t) => t.hash);
  const a = order.indexOf(anchor), b = order.indexOf(toHash);
  if (a < 0 || b < 0) { selected.add(toHash); anchor = toHash; return; }
  const [s, e] = a < b ? [a, b] : [b, a];
  for (let i = s; i <= e; i++) selected.add(order[i]);
}
function toggleSelect(h) {
  if (selected.has(h)) selected.delete(h); else selected.add(h);
  anchor = h;
}
function syncSelectionUI() {
  for (const [h, el] of rows) {
    const on = selected.has(h);
    if (el._.cb.checked !== on) el._.cb.checked = on;
    el._.cb.setAttribute('aria-label', `Select ${el._.title.textContent}`);
    el.classList.toggle('selected', on);
  }
  const all = $('#select-all');
  if (all) {
    const n = currentList.length;
    const s = currentList.reduce((k, t) => k + (selected.has(t.hash) ? 1 : 0), 0);
    all.checked = n > 0 && s === n;
    all.indeterminate = s > 0 && s < n;
  }
  const show = selected.size > 0 && settings.view === 'list';
  $('#bulkbar').hidden = !show;
  document.body.classList.toggle('has-bulk', show);
  if (show) setText($('#bulk-count'), `${selected.size} selected`);
}

/* ---------- render ---------- */
function visibleList() {
  const q = $('#search').value.trim().toLowerCase();
  const f = settings.filter;
  const cat = settings.category;
  const list = [];
  for (const t of torrents.values()) {
    if (f !== 'all' && groupOf(t) !== f) continue;
    if (cat !== '__all' && (cat === '__none' ? t.category : t.category !== cat)) continue;
    if (q && !(t.name.toLowerCase().includes(q) || displayTitle(t).toLowerCase().includes(q))) continue;
    list.push(t);
  }
  const s = SORTS[settings.sort] || SORTS.added;
  const dir = settings.desc ? -1 : 1;
  const keyed = list.map((t) => [s.val(t), t]);
  keyed.sort(([x, a], [y, b]) => {
    let r = s.text ? String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) : x > y ? 1 : x < y ? -1 : 0;
    if (r) return r * dir;
    return (b.added_on || 0) - (a.added_on || 0);
  });
  return keyed.map(([, t]) => t);
}

function render() {
  const all = [...torrents.values()];
  const counts = { all: all.length, downloading: 0, seeding: 0, paused: 0, problems: 0 };
  let left = 0, stalled = 0;
  for (const t of all) {
    const g = groupOf(t);
    counts[g]++;
    if (g === 'downloading') left += t.amount_left ?? t.size * (1 - t.progress);
    if (t.state === 'stalledDL') stalled++;
  }

  for (const btn of $$('#tabs button')) {
    const f = btn.dataset.filter;
    setText($('.count', btn), counts[f] ? String(counts[f]) : '');
    btn.setAttribute('aria-selected', String(f === settings.filter));
  }
  for (const btn of $$('#m-status button')) {
    setText($('.count', btn), String(counts[btn.dataset.filter]));
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === settings.filter));
  }
  setText($('#filter-label'), FILTER_LABEL[settings.filter]);
  setText($('#filter-count'), String(counts[settings.filter]));
  setText($('#filter-sort'), SORTS[settings.sort].label);

  // summary
  setText($('#sum-dl'), String(counts.downloading));
  setText($('#sum-seed'), String(counts.seeding));
  setText($('#sum-left'), bytes(left));
  setText($('#sum-free'), server.free_space_on_disk != null ? bytes(server.free_space_on_disk) : '—');
  const st = $('#sum-stalled');
  st.hidden = !stalled;
  setText($('b', st), String(stalled));
  const alert = $('#sum-alert');
  alert.hidden = !counts.problems;
  const alertText = `${counts.problems} ${counts.problems === 1 ? 'problem' : 'problems'}`;
  if (alert.dataset.t !== alertText) { alert.dataset.t = alertText; alert.innerHTML = `${icon('alert', 14)}${alertText}`; }

  // list
  const list = visibleList();
  currentList = list;
  const visible = new Set(list.map((t) => t.hash));
  for (const h of selected) if (!visible.has(h)) selected.delete(h);

  const isList = settings.view === 'list';
  grid.hidden = isList;
  $('#list').hidden = !isList || !list.length;
  if (isList) renderRows(list); else renderCards(list);
  for (const [h] of cards) if (!torrents.has(h)) cards.delete(h);
  for (const [h] of rows) if (!torrents.has(h)) rows.delete(h);
  syncSelectionUI();

  const empty = $('#empty');
  empty.hidden = list.length > 0;
  if (!list.length) {
    const nothing = torrents.size === 0;
    setText($('#empty-title'), nothing ? 'Nothing on the shelf yet' : 'No matches');
    setText($('#empty-text'), nothing
      ? 'Paste a magnet link anywhere on this page, or drop a .torrent file here.'
      : 'Nothing fits this filter. Try another tab or clear the search.');
    $('[data-action="add"]', empty).hidden = !nothing;
  }

  setText($('#rate-down'), bytes(server.dl_info_speed || 0) + '/s');
  setText($('#rate-up'), bytes(server.up_info_speed || 0) + '/s');
  document.title = server.dl_info_speed > 0 ? `↓ ${bytes(server.dl_info_speed)}/s · ${APP}` : `${APP} · qBittorrent`;

  if (openHash) updateSheet();
}

function renderCategories() {
  const names = Object.keys(categories).sort((a, b) => a.localeCompare(b));
  const opts = names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  const html = `<option value="__all">All categories</option><option value="__none">Uncategorized</option>` + opts;
  if ($('#category').dataset.html === html) return;
  $('#category').dataset.html = html;
  if (settings.category !== '__all' && settings.category !== '__none' && !names.includes(settings.category)) settings.category = '__all';
  for (const sel of [$('#category'), $('#m-category')]) { sel.innerHTML = html; sel.value = settings.category; }
  $('#add-category').innerHTML = `<option value="">None</option>` + opts;
  $('#bulk-category').innerHTML = `<option value="" disabled selected>Category…</option><option value="__none">None</option>` + opts;
}

function syncControls() {
  for (const s of [$('#sort'), $('#m-sort')]) s.value = settings.sort;
  for (const b of [$('#sort-dir'), $('#m-sort-dir')]) {
    b.innerHTML = icon(settings.desc ? 'sortDown' : 'sortUp');
    const label = settings.desc ? 'Descending order (click for ascending)' : 'Ascending order (click for descending)';
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  for (const s of [$('#category'), $('#m-category')]) s.value = settings.category;
  for (const b of $$('[data-view]')) b.setAttribute('aria-checked', String(b.dataset.view === settings.view));
  document.documentElement.dataset.view = settings.view;
}

/* ---------- sync loop ---------- */
function setConn(ok, msg) {
  $('#conn-dot').className = 'dot ' + (ok ? 'ok' : 'bad');
  const status = server.connection_status === 'firewalled' ? 'Connected · firewalled'
    : server.connection_status === 'disconnected' ? 'Client offline' : 'Connected';
  setText($('#conn-text'), ok ? status + (DEMO ? ' · demo' : '') : msg);
}

function apply(d) {
  if (d.full_update) { torrents.clear(); categories = {}; }
  rid = d.rid;
  for (const [h, patch] of Object.entries(d.torrents || {})) {
    const cur = torrents.get(h);
    if (cur) Object.assign(cur, patch);
    else torrents.set(h, { hash: h, name: '', size: 0, progress: 0, dlspeed: 0, upspeed: 0, ratio: 0, added_on: 0, ...patch });
  }
  for (const h of d.torrents_removed || []) { torrents.delete(h); selected.delete(h); }
  if (d.categories) Object.assign(categories, d.categories);
  for (const c of d.categories_removed || []) delete categories[c];
  if (d.server_state) Object.assign(server, d.server_state);
  if (d.full_update || d.categories || d.categories_removed) renderCategories();
}

let lastDisplayError = '';
async function tick() {
  clearTimeout(pollTimer);
  let data = null;
  try {
    data = await api.maindata(rid);
  } catch (e) {
    if (e instanceof AuthError) { location.reload(); return; }
    console.warn('[SeedShelf] qBittorrent request failed:', e);
    setConn(false, e.status ? `qBittorrent answered ${e.status}. Retrying…` : 'Can’t reach qBittorrent. Retrying…');
  }
  if (data) {
    try {
      apply(data);
      setConn(true);
      render();
      ticks++;
      if (openHash && ticks % 3 === 0) loadFiles(openHash);
      lastDisplayError = '';
    } catch (e) {
      // A bug in drawing the page is not a connection problem: say so, and resync from scratch.
      console.error('[SeedShelf] display error:', e);
      rid = 0;
      const msg = `Display error: ${e.message || e}`;
      if (msg !== lastDisplayError) { lastDisplayError = msg; toast(msg, true); }
      setConn(true);
    }
  }
  pollTimer = setTimeout(tick, document.hidden ? Math.max(5000, settings.interval) : settings.interval);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* ---------- actions ---------- */
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
async function run(fn, okMsg) {
  try {
    await fn();
    if (okMsg) toast(okMsg);
    setTimeout(tick, 250);
  } catch (e) {
    if (e instanceof AuthError) { location.reload(); return; }
    toast(e.message || 'Something went wrong', true);
  }
}
const toggleRun = (t) => run(() => (isStopped(t) ? api.start([t.hash]) : api.stop([t.hash])), isStopped(t) ? 'Resumed' : 'Paused');

let pendingDelete = [];
function askDelete(hashes) {
  pendingDelete = hashes;
  const names = hashes.map((h) => torrents.get(h)).filter(Boolean).map(displayTitle);
  $('#delete-title').textContent = hashes.length === 1 ? 'Remove torrent?' : `Remove ${hashes.length} torrents?`;
  $('#delete-name').textContent = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
  $('#delete-files').checked = false;
  $('#delete-dialog').showModal();
}
$('#delete-dialog').addEventListener('close', () => {
  const dlg = $('#delete-dialog');
  if (dlg.returnValue === 'confirm' && pendingDelete.length) {
    const hashes = pendingDelete;
    const withFiles = $('#delete-files').checked;
    if (hashes.includes(openHash)) $('#sheet').close();
    hashes.forEach((h) => selected.delete(h));
    syncSelectionUI();
    const what = hashes.length === 1 ? 'Removed' : `Removed ${hashes.length} torrents`;
    run(() => api.remove(hashes, withFiles), withFiles ? `${what} with files` : `${what} from the list`);
  }
  pendingDelete = [];
  dlg.returnValue = '';
});

// Action menu: used on touch screens, list rows and the details panel on phones.
let actionHash = null;
function openActions(hash, fromSheet = false) {
  const t = torrents.get(hash);
  if (!t) return;
  actionHash = hash;
  const stopped = isStopped(t);
  const p = parseName(t.name, t.content_path);
  $('#actions-kind').textContent = KIND_LABEL[p.kind];
  $('#actions-title').textContent = displayTitle(t);
  const items = [
    ['run', stopped ? 'play' : 'pause', stopped ? 'Resume' : 'Pause'],
    !fromSheet && ['details', 'info', 'Details'],
    ['recheck', 'refresh', 'Recheck files'],
    ['reannounce', 'announce', 'Reannounce to trackers'],
    t.magnet_uri && ['magnet', 'magnet', 'Copy magnet link'],
    ['remove', 'trash', 'Remove…', 'danger'],
  ].filter(Boolean);
  $('#action-list').innerHTML = items.map(([v, ic, label, cls]) => `<button value="${v}" class="${cls || ''}">${icon(ic, 18)}<span>${label}</span></button>`).join('');
  $('#actions-dialog').showModal();
}
$('#actions-dialog').addEventListener('close', async () => {
  const dlg = $('#actions-dialog');
  const v = dlg.returnValue;
  dlg.returnValue = '';
  const t = torrents.get(actionHash);
  actionHash = null;
  if (!t || !v) return;
  if (v === 'run') toggleRun(t);
  else if (v === 'details') openSheet(t.hash);
  else if (v === 'recheck') run(() => api.recheck([t.hash]), 'Recheck started');
  else if (v === 'reannounce') run(() => api.reannounce([t.hash]), 'Reannounced to trackers');
  else if (v === 'magnet') { const ok = await copyText(t.magnet_uri); toast(ok ? 'Magnet link copied' : 'Couldn’t copy the magnet link', !ok); }
  else if (v === 'remove') askDelete([t.hash]);
});

/* ---------- card + row events ---------- */
grid.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const t = torrents.get(card.dataset.hash);
  if (!t) return;
  if (e.target.closest('.toggle-run')) return toggleRun(t);
  if (e.target.closest('.del')) return askDelete([t.hash]);
  if (e.target.closest('.more-btn')) return openActions(t.hash);
  openSheet(t.hash);
});
grid.addEventListener('keydown', (e) => {
  const card = e.target.closest('.card');
  if (!card || e.target !== card) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(card.dataset.hash); }
  if (e.key === 'Delete') { e.preventDefault(); askDelete([card.dataset.hash]); }
});

listBody.addEventListener('click', (e) => {
  const row = e.target.closest('.lrow');
  if (!row) return;
  const h = row.dataset.hash;
  if (!torrents.has(h)) return;
  if (e.target.closest('.row-more')) return openActions(h);
  const check = e.target.closest('.check');
  if (check) {
    if (e.target.tagName !== 'INPUT') return; // the label forwards a second click to the input
    if (e.shiftKey && anchor) selectRange(h);
    else { if (e.target.checked) selected.add(h); else selected.delete(h); anchor = h; }
    syncSelectionUI();
    return;
  }
  if (e.shiftKey && anchor) { selectRange(h); syncSelectionUI(); return; }
  if (e.metaKey || e.ctrlKey) { toggleSelect(h); syncSelectionUI(); return; }
  openSheet(h);
});
listBody.addEventListener('keydown', (e) => {
  const row = e.target.closest('.lrow');
  if (!row || e.target !== row) return;
  const h = row.dataset.hash;
  if (e.key === 'Enter') { e.preventDefault(); openSheet(h); }
  else if (e.key === ' ') { e.preventDefault(); toggleSelect(h); syncSelectionUI(); }
  else if (e.key === 'Delete') { e.preventDefault(); askDelete(selected.size ? [...selected] : [h]); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const next = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
    if (!next) return;
    next.focus();
    if (e.shiftKey) { selected.add(h); selected.add(next.dataset.hash); anchor = h; syncSelectionUI(); }
  }
});
$('#list-head').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sort]');
  if (!b) return;
  const key = b.dataset.sort;
  if (settings.sort === key) settings.desc = !settings.desc;
  else { settings.sort = key; settings.desc = SORTS[key].desc; }
  saveSettings();
  syncControls();
  render();
});
$('#list-head').addEventListener('change', (e) => {
  if (e.target.id !== 'select-all') return;
  for (const t of currentList) { if (e.target.checked) selected.add(t.hash); else selected.delete(t.hash); }
  syncSelectionUI();
});
// Swap broken thumbnails for the plain tile and its type icon.
listBody.addEventListener('error', (e) => {
  if (e.target.tagName !== 'IMG') return;
  const thumb = e.target.closest('.thumb');
  const t = torrents.get(e.target.closest('.lrow')?.dataset.hash);
  if (!thumb || !t) return;
  thumb.classList.add('mini');
  thumb.innerHTML = icon(parseName(t.name, t.content_path).kind, 15);
}, true);

/* ---------- bulk bar ---------- */
$('#bulkbar').addEventListener('click', (e) => {
  const a = e.target.closest('[data-bulk]')?.dataset.bulk;
  if (!a) return;
  const hs = [...selected];
  if (a === 'clear') { selected.clear(); syncSelectionUI(); return; }
  if (!hs.length) return;
  if (a === 'start') run(() => api.start(hs), `Resumed ${plural(hs.length, 'torrent')}`);
  if (a === 'stop') run(() => api.stop(hs), `Paused ${plural(hs.length, 'torrent')}`);
  if (a === 'recheck') run(() => api.recheck(hs), `Rechecking ${plural(hs.length, 'torrent')}`);
  if (a === 'remove') askDelete(hs);
});
$('#bulk-category').addEventListener('change', (e) => {
  const hs = [...selected];
  const cat = e.target.value === '__none' ? '' : e.target.value;
  e.target.selectedIndex = 0;
  if (hs.length) run(() => api.setCategory(hs, cat), `Moved ${plural(hs.length, 'torrent')} to ${cat || 'no category'}`);
});

/* ---------- details sheet ---------- */
const sheet = $('#sheet');
let filesCache = [];

function openSheet(hash) {
  openHash = hash;
  filesCache = [];
  sheet._fullPath = false;
  buildSheet();
  if (!sheet.open) sheet.showModal();
  $('.sheet-core', sheet).scrollTop = 0;
  loadFiles(hash);
}
sheet.addEventListener('close', () => {
  openHash = null;
  const h = sheet.dataset.hash;
  (settings.view === 'list' ? rows.get(h) : cards.get(h))?.focus({ preventScroll: true });
});

function buildSheet() {
  const t = torrents.get(openHash);
  if (!t) return sheet.close();
  sheet.dataset.hash = t.hash;
  const p = parseName(t.name, t.content_path);
  const m = settings.posters ? posters.posterFor(t) : null;
  const art = m && m.poster ? m : null;
  const h = hue(t.hash);
  const heroBg = art?.backdrop
    ? `<div class="hero-bg" style="background-image:url('${posters.imgUrl(art.backdrop, 'w780')}')"></div>`
    : art ? `<div class="hero-bg" style="background-image:url('${posters.imgUrl(art.poster, 'w342')}');filter:blur(30px) saturate(1.3);transform:scale(1.3)"></div>`
      : `<div class="hero-bg cover-bg" style="--h:${h}"></div>`;
  const posterBox = art ? `<img src="${posters.imgUrl(art.poster, 'w342')}" alt="">` : coverHTML(t, p);
  const kind = art?.type === 'tv' ? 'tv' : art?.type === 'movie' ? 'movie' : p.kind;
  const meta = [
    `<span>${esc(KIND_LABEL[kind])}</span>`,
    (art?.year || p.year) ? `<span>${art?.year || p.year}</span>` : '',
    p.kind === 'tv' && p.season != null ? `<span>Season ${p.season}${p.episode != null ? ' · Episode ' + p.episode : ''}</span>` : '',
    p.kind === 'tv' && p.season == null && p.episode != null ? `<span>Episode ${p.episode}</span>` : '',
    art?.rating ? `<span class="star">${icon('star', 13)}${art.rating}</span>` : '',
  ].join('');
  const canRematch = !!settings.tmdbKey;

  sheet.innerHTML = `<div class="sheet-core">
    <div class="hero">
      ${heroBg}
      <button class="icon-btn sheet-close" type="button" aria-label="Close">${icon('x')}</button>
      <div class="hero-poster">${posterBox}</div>
      <div class="hero-text">
        <span class="eyebrow">${esc(t.category || 'Uncategorized')}</span>
        <h2 id="sheet-title">${esc(displayTitle(t))}</h2>
        <div class="hero-meta">${meta}</div>
      </div>
    </div>
    <div class="sheet-body">
      ${art?.overview ? `<p class="overview">${esc(art.overview)}</p>` : ''}
      <div class="progress-big">
        <div class="pb-row"><span class="pct" data-k="pct"></span><span class="state" data-k="state"></span></div>
        <div class="bar"><i data-k="bar"></i></div>
        <div class="qstats"><span data-k="q-speed"></span><span data-k="q-eta"></span><span data-k="q-peers"></span><span data-k="q-avail"></span></div>
      </div>
      <div class="actions">
        <button class="btn" type="button" data-act="run"></button>
        <button class="btn ghost maint" type="button" data-act="recheck">${icon('refresh', 16)}Recheck</button>
        <button class="btn ghost maint" type="button" data-act="reannounce">${icon('announce', 16)}Reannounce</button>
        <button class="btn ghost maint" type="button" data-act="delete">${icon('trash', 16)}Remove</button>
        <button class="btn ghost more-act" type="button" data-act="more">${icon('more', 16)}More</button>
      </div>
      <dl class="kv">
        <div><dt>Size</dt><dd data-k="size"></dd></div>
        <div><dt>Downloaded</dt><dd data-k="downloaded"></dd></div>
        <div><dt>Uploaded</dt><dd data-k="uploaded"></dd></div>
        <div><dt>Ratio</dt><dd data-k="ratio"></dd></div>
        <div><dt>Added</dt><dd data-k="added"></dd></div>
        <div><dt>Completed</dt><dd data-k="completed"></dd></div>
        <div><dt>Category</dt><dd><select class="cat-select" aria-label="Category">${['', ...Object.keys(categories).sort((a, b) => a.localeCompare(b))].map((c) => `<option value="${esc(c)}" ${c === (t.category || '') ? 'selected' : ''}>${esc(c || 'None')}</option>`).join('')}</select></dd></div>
        <div><dt>Queue</dt><dd data-k="queue"></dd></div>
        <div><dt>Tracker</dt><dd data-k="tracker"></dd></div>
        <div class="wide path-cell"><dt>Saved to</dt><dd>
          <span class="path" data-k="path"></span>
          <span class="path-actions">
            <button type="button" class="link-btn" data-act="toggle-path">Show full path</button>
            <button type="button" class="link-btn" data-act="copy-path">${icon('copy', 13)}Copy</button>
          </span>
        </dd></div>
      </dl>
      <div>
        <h3 class="section-title"><span>Files</span><span data-k="fcount"></span></h3>
        <ul class="files" data-k="files"><li class="more">Loading…</li></ul>
      </div>
      <div class="rematch">
        <h3 class="section-title"><span>Poster</span></h3>
        ${canRematch ? `
        <form data-k="rematch">
          <input name="q" value="${esc(p.title)}" placeholder="Search TMDB" aria-label="Search TMDB">
          <select name="type" aria-label="Type">
            <option value="multi">Any</option>
            <option value="movie" ${p.kind === 'movie' ? 'selected' : ''}>Movie</option>
            <option value="tv" ${p.kind === 'tv' ? 'selected' : ''}>TV</option>
          </select>
          <button class="btn small" type="submit">${icon('search', 15)}Find</button>
        </form>
        <div class="results" data-k="results"></div>` : `<p class="field-hint">Add a free TMDB key in Settings to get posters for movies and TV.</p>`}
        <div class="rematch-links">
          ${posters.hasOverride(t.hash) ? `<button type="button" class="link-btn" data-act="auto-poster">Use automatic poster</button>` : ''}
          ${art ? `<button type="button" class="link-btn" data-act="no-poster">Use generated cover instead</button>` : ''}
        </div>
      </div>
      <p class="raw-name">${esc(t.name)}</p>
    </div>
  </div>`;
  updateSheet();
  renderFiles();
}

function updateSheet() {
  const t = torrents.get(openHash);
  if (!t) { sheet.close(); return; }
  const q = (k) => sheet.querySelector(`[data-k="${k}"]`);
  if (!q('pct')) return;
  const [label, tone] = stateOf(t);
  const g = groupOf(t);
  $('.progress-big', sheet).style.setProperty('--tone', `var(--${TONE_VAR[tone]})`);
  setText(q('pct'), pct(t.progress));
  setText(q('state'), label);
  q('bar').style.transform = `scaleX(${t.progress || 0})`;

  setText(q('q-speed'), [t.dlspeed > 0 && '↓ ' + speed(t.dlspeed), t.upspeed > 0 && '↑ ' + speed(t.upspeed)].filter(Boolean).join('  '));
  setText(q('q-eta'), g === 'downloading' ? (t.dlspeed > 0 && eta(t.eta) ? eta(t.eta) + ' left' : 'No time estimate') : t.progress >= 1 ? 'Complete' : '');
  setText(q('q-peers'), `${t.num_seeds ?? 0} seeds · ${t.num_leechs ?? 0} peers`);
  setText(q('q-avail'), t.progress < 1 && t.availability >= 0 ? `${t.availability.toFixed(2)} availability` : '');

  const stopped = isStopped(t);
  const runBtn = $('[data-act="run"]', sheet);
  const runHTML = `${icon(stopped ? 'play' : 'pause', 16)}${stopped ? 'Resume' : 'Pause'}`;
  if (runBtn.dataset.html !== runHTML) { runBtn.innerHTML = runHTML; runBtn.dataset.html = runHTML; }

  setText(q('size'), t.size > 0 ? bytes(t.size) : '—');
  setText(q('downloaded'), bytes(t.downloaded || 0));
  setText(q('uploaded'), bytes(t.uploaded || 0));
  setText(q('ratio'), (t.ratio ?? 0).toFixed(2));
  setText(q('added'), when(t.added_on));
  setText(q('completed'), when(t.completion_on));
  setText(q('queue'), t.priority > 0 ? '#' + t.priority : '—');
  setText(q('tracker'), trackerHost(t.tracker));
  const path = t.content_path || t.save_path || '';
  setText(q('path'), sheet._fullPath ? path || '—' : shortPath(path));
  q('path').title = path;
  setText($('[data-act="toggle-path"]', sheet), sheet._fullPath ? 'Show short path' : 'Show full path');
}

async function loadFiles(hash) {
  try {
    const files = await api.files(hash);
    if (hash !== openHash) return;
    filesCache = files;
    renderFiles();
  } catch (e) {
    if (e instanceof AuthError) location.reload();
  }
}

function renderFiles() {
  const ul = sheet.querySelector('[data-k="files"]');
  if (!ul || !filesCache.length) return;
  const MAX = 80;
  const many = filesCache.length > 1;
  setText(sheet.querySelector('[data-k="fcount"]'), plural(filesCache.length, 'file'));
  const html = filesCache.slice(0, MAX).map((f, i) => {
    const idx = f.index ?? i;
    const skip = f.priority === 0;
    const name = f.name.split(/[\\/]/).slice(-2).join(' / ');
    return `<li class="${skip ? 'skip' : ''}">
      ${many ? `<label class="check" title="${skip ? 'Skipped. Tick to download' : 'Untick to skip this file'}"><input type="checkbox" data-file="${idx}" ${skip ? '' : 'checked'} aria-label="Download ${esc(name)}"><span></span></label>` : '<span></span>'}
      <span class="fname">${esc(name)}</span>
      <span class="fsize">${skip ? '<em class="skip-tag">Skipped</em>' : ''}${bytes(f.size)} · ${pct(f.progress)}</span>
      <span class="fbar"><i style="transform:scaleX(${f.progress})"></i></span>
    </li>`;
  }).join('') + (filesCache.length > MAX ? `<li class="more">+ ${filesCache.length - MAX} more</li>` : '');
  if (ul.dataset.sig !== html) { ul.dataset.sig = html; ul.innerHTML = html; }
}

sheet.addEventListener('click', async (e) => {
  if (e.target === sheet) return sheet.close();
  const t = torrents.get(openHash);
  if (!t) return;
  if (e.target.closest('.sheet-close')) return sheet.close();
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'run') return toggleRun(t);
  if (act === 'recheck') return run(() => api.recheck([t.hash]), 'Recheck started');
  if (act === 'reannounce') return run(() => api.reannounce([t.hash]), 'Reannounced to trackers');
  if (act === 'delete') return askDelete([t.hash]);
  if (act === 'more') return openActions(t.hash, true);
  if (act === 'toggle-path') { sheet._fullPath = !sheet._fullPath; return updateSheet(); }
  if (act === 'copy-path') {
    const ok = await copyText(t.content_path || t.save_path || '');
    return toast(ok ? 'Path copied' : 'Couldn’t copy the path', !ok);
  }
  if (act === 'no-poster') { posters.setOverride(t.hash, null); return buildSheet(); }
  if (act === 'auto-poster') { posters.clearOverride(t.hash); return buildSheet(); }
  const pickBtn = e.target.closest('[data-pick]');
  if (pickBtn) {
    posters.setOverride(t.hash, sheet._results[Number(pickBtn.dataset.pick)]);
    toast('Poster updated');
    buildSheet();
  }
});
sheet.addEventListener('change', (e) => {
  if (e.target.matches('.cat-select')) run(() => api.setCategory([openHash], e.target.value), 'Category changed');
  const fileInput = e.target.closest('[data-file]');
  if (fileInput) {
    const hash = openHash;
    const on = fileInput.checked;
    run(async () => { await api.filePrio(hash, [fileInput.dataset.file], on ? 1 : 0); await loadFiles(hash); }, on ? 'File will download' : 'File skipped');
  }
});
sheet.addEventListener('submit', async (e) => {
  if (!e.target.matches('[data-k="rematch"]')) return;
  e.preventDefault();
  const fd = new FormData(e.target);
  const box = sheet.querySelector('[data-k="results"]');
  box.innerHTML = '<span class="field-hint">Searching…</span>';
  try {
    const results = await posters.search(String(fd.get('q')), String(fd.get('type')));
    sheet._results = results;
    box.innerHTML = results.length ? results.map((r, i) => `
      <button type="button" data-pick="${i}" title="${esc(r.title)}${r.year ? ' (' + r.year + ')' : ''}">
        <img src="${posters.imgUrl(r.poster, 'w185')}" alt="" loading="lazy">
        <span class="r-title">${esc(r.title)}</span>
        <span>${r.year || ''} ${r.type === 'tv' ? '· TV' : ''}</span>
      </button>`).join('') : '<span class="field-hint">No results. Try a shorter title.</span>';
  } catch (err) {
    box.innerHTML = `<span class="field-hint">${esc(err.message)}</span>`;
  }
});

/* ---------- add dialog ---------- */
const addDlg = $('#add-dialog');
let addFiles = [];
function openAdd(prefill = '') {
  if (prefill) {
    const ta = $('#add-urls');
    ta.value = ta.value.trim() ? ta.value.trim() + '\n' + prefill : prefill;
  }
  renderChips();
  if (!addDlg.open) addDlg.showModal();
  if (!addFiles.length) $('#add-urls').focus();
}
function renderChips() {
  $('#add-chips').innerHTML = addFiles.map((f, i) => `<li><span>${esc(f.name)}</span><button type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">${icon('x', 13)}</button></li>`).join('');
}
function takeFiles(list) {
  const torrentsOnly = [...list].filter((f) => /\.torrent$/i.test(f.name) || f.type === 'application/x-bittorrent');
  addFiles.push(...torrentsOnly);
  return torrentsOnly.length;
}
$('#open-add').addEventListener('click', () => openAdd());
document.addEventListener('click', (e) => { if (e.target.closest('[data-action="add"]')) openAdd(); });
$('#add-browse').addEventListener('click', () => $('#add-files').click());
$('#add-files').addEventListener('change', (e) => { takeFiles(e.target.files); e.target.value = ''; renderChips(); });
$('#add-chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-rm]');
  if (b) { addFiles.splice(Number(b.dataset.rm), 1); renderChips(); }
});
const drop = $('#add-drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); takeFiles(e.dataTransfer.files); renderChips(); });

$('#add-form').addEventListener('submit', async (e) => {
  const submitter = e.submitter;
  if (!submitter || submitter.value !== 'submit') return;
  e.preventDefault();
  const form = e.target;
  const urls = $('#add-urls').value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!urls.length && !addFiles.length) { toast('Paste a magnet link or choose a .torrent file', true); return; }
  const fd = new FormData();
  if (urls.length) fd.append('urls', urls.join('\n'));
  for (const f of addFiles) fd.append('torrents', f, f.name);
  if (form.category.value) fd.append('category', form.category.value);
  if (form.savepath.value.trim()) fd.append('savepath', form.savepath.value.trim());
  if (form.stopped.checked) { fd.append('stopped', 'true'); fd.append('paused', 'true'); }
  if (form.sequential.checked) fd.append('sequentialDownload', 'true');
  if (form.firstLast.checked) fd.append('firstLastPiecePrio', 'true');
  const btn = $('#add-submit');
  btn.disabled = true;
  try {
    const res = await api.add(fd);
    if (typeof res === 'string' && /fail/i.test(res)) throw new Error('qBittorrent rejected it. Is it already on the list?');
    toast(`Added ${plural(urls.length + addFiles.length, 'torrent')}`);
    $('#add-urls').value = '';
    addFiles = [];
    renderChips();
    addDlg.close();
    setTimeout(tick, 400);
  } catch (err) {
    if (err instanceof AuthError) { location.reload(); return; }
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

// Paste a magnet anywhere
document.addEventListener('paste', (e) => {
  if (e.target.closest('input, textarea, [contenteditable]')) return;
  const text = e.clipboardData?.getData('text') || '';
  const links = text.split(/\s+/).filter((s) => /^magnet:\?/i.test(s) || /^https?:\/\/.+\.torrent(\?|$)/i.test(s));
  if (links.length) { e.preventDefault(); openAdd(links.join('\n')); }
});

// Drop .torrent files anywhere
const overlay = $('#drop-overlay');
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (!hasFiles(e) || addDlg.open) return; dragDepth++; overlay.hidden = false; });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; overlay.hidden = true; } });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  overlay.hidden = true;
  if (takeFiles(e.dataTransfer.files)) openAdd();
  else toast('Only .torrent files can be dropped here', true);
});

/* ---------- settings dialog ---------- */
const setDlg = $('#settings-dialog');
function syncSettingsUI() {
  $('#set-tmdb').value = settings.tmdbKey;
  for (const b of $$('#set-theme button')) b.setAttribute('aria-checked', String(b.dataset.themeOpt === settings.theme));
  $('#set-posters').checked = settings.posters;
  $('#set-interval').value = String(settings.interval);
  for (const b of $$('#set-size button')) b.setAttribute('aria-checked', String(b.dataset.size === settings.size));
  document.documentElement.dataset.size = settings.size;
}
function openSettings(focusKey = false) {
  syncSettingsUI();
  setDlg.showModal();
  if (focusKey) $('#set-tmdb').focus();
}
$('#open-settings').addEventListener('click', () => openSettings());
$('#set-tmdb').addEventListener('change', (e) => {
  settings.tmdbKey = e.target.value.trim();
  saveSettings();
  posters.keyChanged();
  updatePosterPrompt();
  rerenderAll();
});
$('#set-tmdb-test').addEventListener('click', async (e) => {
  settings.tmdbKey = $('#set-tmdb').value.trim();
  saveSettings();
  updatePosterPrompt();
  if (!settings.tmdbKey) return toast('Paste a key first', true);
  e.target.disabled = true;
  try {
    await posters.testKey();
    posters.keyChanged();
    toast('TMDB key works');
    rerenderAll();
  } catch (err) { toast(err.message, true); }
  finally { e.target.disabled = false; }
});
$('#set-tmdb-reveal').addEventListener('click', (e) => {
  const input = $('#set-tmdb');
  const show = input.classList.toggle('masked') === false;
  const btn = e.currentTarget;
  btn.innerHTML = icon(show ? 'eyeOff' : 'eye');
  btn.setAttribute('aria-label', show ? 'Hide key' : 'Show key');
  btn.title = show ? 'Hide key' : 'Show key';
});
setDlg.addEventListener('close', () => {
  // Always re-mask the key when Settings closes.
  $('#set-tmdb').classList.add('masked');
  const btn = $('#set-tmdb-reveal');
  btn.innerHTML = icon('eye');
  btn.setAttribute('aria-label', 'Show key');
  btn.title = 'Show key';
});
$('#set-theme').addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme-opt]');
  if (!b) return;
  settings.theme = b.dataset.themeOpt;
  saveSettings();
  applyTheme();
  syncSettingsUI();
});
$('#set-posters').addEventListener('change', (e) => { settings.posters = e.target.checked; saveSettings(); rerenderAll(); });
$('#set-interval').addEventListener('change', (e) => { settings.interval = Number(e.target.value); saveSettings(); tick(); });
$('#set-size').addEventListener('click', (e) => {
  const b = e.target.closest('[data-size]');
  if (!b) return;
  settings.size = b.dataset.size;
  saveSettings();
  syncSettingsUI();
  rerenderAll();
});
$('#set-clear-cache').addEventListener('click', () => { posters.clearCache(); rerenderAll(); toast('Poster cache cleared. Posters you picked yourself were kept.'); });
$('#set-reset').addEventListener('click', () => {
  Object.assign(settings, DEFAULTS, { tmdbKey: settings.tmdbKey });
  saveSettings();
  applyTheme();
  syncSettingsUI();
  syncControls();
  rerenderAll();
  tick();
  toast('Settings reset. Your TMDB key was kept.');
});
$('#logout').addEventListener('click', async () => {
  try { await api.logout(); } catch {}
  location.reload();
});

function rerenderAll() {
  for (const el of cards.values()) el._.artKey = null;
  for (const el of rows.values()) el._.thumbKey = null;
  render();
}

/* ---------- theme ---------- */
const prefersLight = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const theme = settings.theme === 'system' ? (prefersLight.matches ? 'light' : 'dark') : settings.theme;
  document.documentElement.dataset.theme = theme;
  $('meta[name="theme-color"]').content = theme === 'light' ? '#f2f1ee' : '#08080b';
  const btn = $('#theme-toggle');
  const next = theme === 'light' ? 'dark' : 'light';
  btn.innerHTML = icon(theme === 'light' ? 'moon' : 'sun');
  btn.setAttribute('aria-label', `Switch to ${next} mode`);
  btn.title = `Switch to ${next} mode`;
}
prefersLight.addEventListener('change', () => { if (settings.theme === 'system') applyTheme(); });
$('#theme-toggle').addEventListener('click', () => {
  settings.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  saveSettings();
  applyTheme();
  syncSettingsUI();
});
// Buttons that close their dialog without submitting a form.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-close]');
  if (b) b.closest('dialog')?.close();
});

/* ---------- toolbar, filters, view ---------- */
function setFilter(f) { settings.filter = f; saveSettings(); render(); }
function setView(v) {
  if (settings.view === v) return;
  settings.view = v;
  if (v === 'shelf') selected.clear();
  saveSettings();
  syncControls();
  render();
}
function setSortKey(key) { settings.sort = key; settings.desc = SORTS[key].desc; saveSettings(); syncControls(); render(); }
function flipDir() { settings.desc = !settings.desc; saveSettings(); syncControls(); render(); }
function setCategory(c) { settings.category = c; saveSettings(); syncControls(); render(); }

$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (b) setFilter(b.dataset.filter); });
$('#m-status').innerHTML = FILTERS.map((f) => `<button type="button" data-filter="${f}"><span>${FILTER_LABEL[f]}</span><span class="count"></span></button>`).join('');
$('#m-status').addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (b) setFilter(b.dataset.filter); });
const sortOptions = Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('');
for (const s of [$('#sort'), $('#m-sort')]) {
  s.innerHTML = sortOptions;
  s.addEventListener('change', (e) => setSortKey(e.target.value));
}
for (const b of [$('#sort-dir'), $('#m-sort-dir')]) b.addEventListener('click', flipDir);
for (const s of [$('#category'), $('#m-category')]) s.addEventListener('change', (e) => setCategory(e.target.value));
for (const b of $$('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
$('#open-filters').addEventListener('click', () => { render(); $('#filters-dialog').showModal(); });
$('#open-help').addEventListener('click', () => $('#help-dialog').showModal());
$('#search').addEventListener('input', () => render());
$('#search').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; render(); e.target.blur(); } });
$('#sum-alert').addEventListener('click', () => setFilter('problems'));

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  if (e.target.closest('input:not([type=checkbox]), textarea, select, [contenteditable]')) return;
  if ($('dialog[open]')) return;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'a' && settings.view === 'list') {
    e.preventDefault();
    for (const t of currentList) selected.add(t.hash);
    syncSelectionUI();
    return;
  }
  if (mod || e.altKey) return;
  if (e.key === 'Escape' && selected.size) { selected.clear(); syncSelectionUI(); return; }
  if (e.key === 'Delete' && selected.size) { e.preventDefault(); askDelete([...selected]); return; }
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
  else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openAdd(); }
  else if (e.key === 'v' || e.key === 'V') { e.preventDefault(); setView(settings.view === 'list' ? 'shelf' : 'list'); }
  else if (e.key === '?') { e.preventDefault(); $('#help-dialog').showModal(); }
});

/* ---------- poster prompt ---------- */
const PROMPT_KEY = 'shelf.banner.dismissed';
function updatePosterPrompt() {
  const dismissed = localStorage.getItem(PROMPT_KEY) === '1';
  $('#poster-prompt').hidden = !!settings.tmdbKey || dismissed;
}
$('#pp-setup').addEventListener('click', () => openSettings(true));
$('#pp-close').addEventListener('click', () => {
  localStorage.setItem(PROMPT_KEY, '1');
  updatePosterPrompt();
  toast('You can add a TMDB key any time in Settings');
});

/* ---------- toasts ---------- */
function toast(msg, isErr = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.innerHTML = `${icon(isErr ? 'alert' : 'check', 16)}<span></span>`;
  el.lastChild.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); el.addEventListener('animationend', () => el.remove(), { once: true }); }, isErr ? 4200 : 2400);
}

/* ---------- boot ---------- */
posters.initPosters(() => settings.tmdbKey, (hash) => {
  const t = torrents.get(hash);
  if (!t) return;
  const card = cards.get(hash);
  if (card) { card._.artKey = null; updateCard(card, t); }
  const row = rows.get(hash);
  if (row) { row._.thumbKey = null; updateRow(row, t); }
  if (hash === openHash) buildSheet();
}, () => toast('TMDB rejected your API key. Check it in Settings.', true));
if (DEMO) posters.seed((await import('./demo.js')).DEMO_POSTERS);
buildListHead();
hydrateIcons();
applyTheme();
syncSettingsUI();
syncControls();
updatePosterPrompt();
api.version().then((v) => { setText($('#version'), `qBittorrent ${v}`); setText($('#set-version'), `${APP} · qBittorrent ${v}`); }).catch(() => {});
tick();
