// Poster lookup through TMDB (themoviedb.org), cached in localStorage.
// Accepts either a v3 API key or a v4 "API Read Access Token" (starts with "eyJ").
import { parseName } from './titles.js';

const STORE = 'shelf.posters.v1';
const RETRY_MISSES_AFTER = 3 * 24 * 3600 * 1000;
const IMG = 'https://image.tmdb.org/t/p/';
// After a failed request: how long to leave that title alone, and how long to pause every lookup.
const TITLE_RETRY = 2 * 60 * 1000;
const PAUSE = 30 * 1000;

let getKey = () => '';
let onUpdate = () => {};
let onRejected = () => {};
let db = load();
const queue = [];
const queued = new Set();
let active = 0;
let saveTimer = 0;
let keyRejected = false;
let pausedUntil = 0;           // TMDB is rate limiting, down or unreachable
const failedUntil = new Map(); // query key -> when it may be tried again
let seeds = null;              // demo mode: built-in matches, never written to storage

function load() {
  try { return { q: {}, o: {}, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; }
  catch { return { q: {}, o: {} }; }
}
function write() {
  clearTimeout(saveTimer);
  if (seeds) return; // the demo must not mix its matches into a real cache
  try { localStorage.setItem(STORE, JSON.stringify(db)); } catch {}
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 400);
}
function forgetFailures() {
  keyRejected = false;
  pausedUntil = 0;
  failedUntil.clear();
}
const blocked = () => keyRejected || Date.now() < pausedUntil;

export function initPosters(keyFn, updateFn, rejectedFn = () => {}) {
  getKey = keyFn;
  onUpdate = updateFn;
  onRejected = rejectedFn;
}

export function imgUrl(path, size = 'w342') {
  return path ? IMG + size + path : '';
}

const queryKey = (p) => `${p.kind}|${p.title.toLowerCase()}|${p.year || ''}`;

// Returns the cached match for a torrent ({poster, backdrop, title, ...}), or null.
// When nothing is cached yet, a lookup is queued and onUpdate(hash) fires once it lands.
export function posterFor(t) {
  if (t.hash in db.o) return db.o[t.hash];
  const p = parseName(t.name, t.content_path);
  if (p.kind !== 'movie' && p.kind !== 'tv') return null;
  const k = queryKey(p);
  const hit = db.q[k];
  if (hit && !hit.none) return hit;
  if (hit && hit.none && Date.now() - hit.ts < RETRY_MISSES_AFTER) return null;
  if (getKey() && !blocked() && Date.now() >= (failedUntil.get(k) || 0)) enqueue(k, p, t.hash);
  return null;
}

function enqueue(k, p, hash) {
  if (queued.has(k)) { queue.find((j) => j.k === k)?.hashes.add(hash); return; }
  queued.add(k);
  queue.push({ k, p, hashes: new Set([hash]) });
  pump();
}

async function pump() {
  if (blocked()) {
    // Every lookup would fail: drop the queue. Rendering asks again once the pause is over.
    for (const job of queue.splice(0)) queued.delete(job.k);
    return;
  }
  while (active < 3 && queue.length) {
    const job = queue.shift();
    active++;
    let found = false;
    lookup(job.p)
      .then((res) => { db.q[job.k] = res || { none: true, ts: Date.now() }; found = !!res; save(); })
      .catch((e) => {
        if (e.status === 401) {
          if (!keyRejected) { keyRejected = true; onRejected(); }
          return;
        }
        failedUntil.set(job.k, Date.now() + TITLE_RETRY);
        // Rate limited, server error or no connection affects every title, not just this one.
        if (!e.status || e.status === 429 || e.status >= 500) pausedUntil = Date.now() + Math.max(PAUSE, e.retryAfter || 0);
      })
      .finally(() => {
        active--;
        queued.delete(job.k);
        // Only on success: updating a card asks for its poster again, so doing it after a
        // failure would retry in a tight loop.
        if (found) job.hashes.forEach((h) => onUpdate(h));
        pump();
      });
  }
}

async function tmdb(path, params) {
  const key = getKey().trim();
  const url = new URL('https://api.themoviedb.org/3/' + path);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, v);
  const headers = { accept: 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  else url.searchParams.set('api_key', key);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const err = new Error(res.status === 401 ? 'TMDB rejected the API key' : `TMDB error ${res.status}`);
    err.status = res.status;
    err.retryAfter = Math.min(Number(res.headers.get('retry-after')) || 0, 600) * 1000;
    throw err;
  }
  return res.json();
}

// Compare titles by letters and digits in any script; accents don't matter ("Amelie" = "Amélie").
const norm = (s) => (s || '').normalize('NFKD').replace(/[\u0300-\u036f]+/g, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

function pick(results, p) {
  const withArt = results.filter((r) => r.poster_path && (r.media_type ? r.media_type !== 'person' : true));
  if (!withArt.length) return null;
  const want = norm(p.title);
  if (!want) return withArt[0];
  const exact = withArt.slice(0, 6).find((r) => norm(r.title || r.name) === want || norm(r.original_title || r.original_name) === want);
  return exact || withArt[0];
}

function toResult(r, type) {
  const date = r.release_date || r.first_air_date || '';
  return {
    id: r.id,
    type: r.media_type || type,
    title: r.title || r.name,
    year: date ? Number(date.slice(0, 4)) : null,
    poster: r.poster_path || null,
    backdrop: r.backdrop_path || null,
    overview: r.overview || '',
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
  };
}

async function lookup(p) {
  const base = { query: p.title, include_adult: 'false' };
  if (p.kind === 'tv') {
    let r = p.year ? pick((await tmdb('search/tv', { ...base, first_air_date_year: p.year })).results, p) : null;
    if (!r) r = pick((await tmdb('search/tv', base)).results, p);
    if (r) return toResult(r, 'tv');
  } else {
    let r = p.year ? pick((await tmdb('search/movie', { ...base, year: p.year })).results, p) : null;
    if (!r) r = pick((await tmdb('search/movie', base)).results, p);
    if (r) return toResult(r, 'movie');
  }
  const r = pick((await tmdb('search/multi', base)).results, p);
  return r ? toResult(r, r.media_type) : null;
}

// Manual search used by the "Change poster" panel.
export async function search(query, type = 'multi') {
  const data = await tmdb('search/' + type, { query, include_adult: 'false' });
  return data.results
    .filter((r) => r.poster_path && r.media_type !== 'person')
    .slice(0, 12)
    .map((r) => toResult(r, type === 'multi' ? r.media_type : type));
}

// Demo mode: preload known matches. From here on nothing is saved to storage.
export function seed(matches) {
  seeds = matches || {};
  for (const [k, v] of Object.entries(seeds)) if (!db.q[k] || db.q[k].none) db.q[k] = v;
}

export function setOverride(hash, result) {
  db.o[hash] = result; // null = always use the generated cover
  save();
  onUpdate(hash);
}

export function clearOverride(hash) {
  delete db.o[hash];
  save();
  onUpdate(hash);
}

export function hasOverride(hash) {
  return hash in db.o;
}

// Forgets every automatic match so titles are looked up again. Posters picked by hand stay.
export function clearCache() {
  db.q = { ...seeds };
  forgetFailures();
  write();
}

export function keyChanged() {
  forgetFailures();
  for (const k of Object.keys(db.q)) if (db.q[k].none) delete db.q[k];
  save();
}

export async function testKey() {
  await tmdb('configuration', {});
  forgetFailures();
  return true;
}
