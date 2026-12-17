// Thin wrapper around qBittorrent's Web API v2 (works with qBittorrent 4.x and 5.x).
// Add ?demo to the page URL to run against fake torrents instead.
export const DEMO = new URLSearchParams(location.search).has('demo');

export class AuthError extends Error {}

async function call(path, { params, form, data } = {}) {
  let url = 'api/v2/' + path;
  if (params) url += '?' + new URLSearchParams(params);
  const init = { method: 'GET', credentials: 'same-origin' };
  if (form) { init.method = 'POST'; init.body = new URLSearchParams(form); }
  if (data) { init.method = 'POST'; init.body = data; }
  const res = await fetch(url, init);
  if (res.status === 401 || res.status === 403) throw new AuthError('Signed out');
  if (!res.ok) {
    const err = new Error(`${path} failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const type = res.headers.get('content-type') || '';
  return type.includes('json') ? res.json() : res.text();
}

// qBittorrent 5 renamed pause/resume to stop/start. Try the new name, fall back to the old one.
async function startStop(newName, oldName, hashes) {
  const form = { hashes: hashes.join('|') };
  try { return await call('torrents/' + newName, { form }); }
  catch (e) { if (e.status === 404) return call('torrents/' + oldName, { form }); throw e; }
}

const real = {
  version: () => call('app/version'),
  maindata: (rid) => call('sync/maindata', { params: { rid } }),
  files: (hash) => call('torrents/files', { params: { hash } }),
  start: (hashes) => startStop('start', 'resume', hashes),
  stop: (hashes) => startStop('stop', 'pause', hashes),
  remove: (hashes, deleteFiles) =>
    call('torrents/delete', { form: { hashes: hashes.join('|'), deleteFiles: String(!!deleteFiles) } }),
  recheck: (hashes) => call('torrents/recheck', { form: { hashes: hashes.join('|') } }),
  reannounce: (hashes) => call('torrents/reannounce', { form: { hashes: hashes.join('|') } }),
  setCategory: (hashes, category) =>
    call('torrents/setCategory', { form: { hashes: hashes.join('|'), category } }),
  filePrio: (hash, ids, priority) =>
    call('torrents/filePrio', { form: { hash, id: ids.join('|'), priority: String(priority) } }),
  add: (formData) => call('torrents/add', { data: formData }),
  logout: () => call('auth/logout', { form: {} }),
};

export const api = DEMO ? (await import('./demo.js')).demo : real;
