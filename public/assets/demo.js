// Fake qBittorrent backend for ?demo mode. Simulates progress so the UI can be tried without a client.
const GB = 1024 ** 3, MB = 1024 ** 2;
const now = Math.floor(Date.now() / 1000);

// Demo titles are open-licence (Blender Studio) or public-domain works, plus free software,
// music and books, so screenshots never advertise copyrighted releases.
const seed = [
  ['Big.Buck.Bunny.2008.1080p.BluRay.x264-OPEN', 1.4 * GB, 1, 'uploading', 'Movies', 'Big.Buck.Bunny.2008.1080p.BluRay.x264-OPEN.mkv'],
  ['Sintel.2010.2160p.WEB-DL.HEVC.DDP5.1', 6.2 * GB, 0.63, 'downloading', 'Movies', 'Sintel.2010.2160p.WEB-DL.HEVC.DDP5.1.mkv'],
  ['Tears.of.Steel.2012.1080p.WEBRip.x265', 2.1 * GB, 0.18, 'downloading', 'Movies', 'Tears.of.Steel.2012.1080p.WEBRip.x265.mp4'],
  ['Flash.Gordon.1954.S01E03.The.Lure.of.Light.720p.WEB', 0.7 * GB, 0.41, 'stalledDL', 'TV', 'Flash.Gordon.1954.S01E03.The.Lure.of.Light.720p.WEB.mkv'],
  ['Metropolis.1927.Restored.1080p.BluRay.x264', 7.4 * GB, 0.34, 'downloading', 'Movies', 'Metropolis.1927.Restored.1080p.BluRay.x264.mkv'],
  ['Night.of.the.Living.Dead.1968.REMASTERED.1080p.BluRay', 8.3 * GB, 1, 'stoppedUP', 'Movies', 'Night.of.the.Living.Dead.1968.REMASTERED.1080p.BluRay.mkv'],
  ['Nosferatu.1922.720p.BluRay.x264', 3.0 * GB, 0, 'queuedDL', 'Movies', 'Nosferatu.1922.720p.BluRay.x264.mkv'],
  ['Agent.327.Operation.Barbershop.2017.1080p.WEB', 0.3 * GB, 0.87, 'downloading', 'Movies', 'Agent.327.Operation.Barbershop.2017.1080p.WEB.mp4'],
  ['ubuntu-24.04.1-desktop-amd64.iso', 5.7 * GB, 1, 'stalledUP', 'Software', 'ubuntu-24.04.1-desktop-amd64.iso'],
  ['Kevin MacLeod - Royalty Free Collection (2014) [FLAC]', 1.9 * GB, 1, 'uploading', 'Music', 'Kevin MacLeod - Royalty Free Collection (2014) [FLAC]'],
  ['The.General.1926.1080p.BluRay', 4.6 * GB, 1, 'stalledUP', 'Movies', 'The.General.1926.1080p.BluRay.mkv'],
  ['Project Gutenberg - Top 100 Classics [EPUB]', 0, 0, 'metaDL', 'Books', 'Project Gutenberg - Top 100 Classics [EPUB]'],
  ['Elephants.Dream.2006.1080p.BluRay', 1.1 * GB, 0.92, 'missingFiles', 'Movies', 'Elephants.Dream.2006.1080p.BluRay.mkv'],
  ['Charade.1963.1080p.BluRay.x264', 6.1 * GB, 1, 'uploading', 'Movies', 'Charade.1963.1080p.BluRay.x264.mkv'],
  ['Cosmos.Laundromat.2015.1080p.WEB', 0.8 * GB, 0.72, 'checkingDL', 'Movies', 'Cosmos.Laundromat.2015.1080p.WEB.mp4'],
  ['Yo.Frankie.PC.Game.2008', 0.6 * GB, 1, 'stalledUP', 'Games', 'Yo.Frankie.PC.Game.2008'],
  ['Spring.2019.Blender.Open.Movie.1080p.WEB-DL', 0.9 * GB, 0.05, 'stoppedDL', 'Movies', 'Spring.2019.Blender.Open.Movie.1080p.WEB-DL.mkv'],
];

// Poster matches for the demo titles, captured once from TMDB so the demo shows real
// artwork without an API key. Images are served by image.tmdb.org (see README credits).
export const DEMO_POSTERS = {
  "movie|big buck bunny|2008": { id: 10378, type: 'movie', title: "Big Buck Bunny", year: 2008, poster: '/i9jJzvoXET4D9pOkoEwncSdNNER.jpg', backdrop: '/xtdybjRRZ15mCrPOvEld305myys.jpg', rating: 6.5 },
  "movie|sintel|2010": { id: 45745, type: 'movie', title: "Sintel", year: 2010, poster: '/l98Zns4oQe1BSvbF4hJ8oL6VSf0.jpg', backdrop: '/msqeiEyIRpPAtrCeRGFNZQ9tkJL.jpg', rating: 7.3 },
  "movie|tears of steel|2012": { id: 133701, type: 'movie', title: "Tears of Steel", year: 2012, poster: '/8qy3jRmaHR7f8VZh3iXCqCWfFsH.jpg', backdrop: '/fOy6SL5Zs2PFcNXwqEPIDPrLB1q.jpg', rating: 5.7 },
  "tv|flash gordon|1954": { id: 15116, type: 'tv', title: "Flash Gordon", year: 1954, poster: '/nVvlGQP8JW05oOvDj8R6V8HeaHL.jpg', backdrop: '/zDzdKUq7mi33Rxcs3hOIH3qd2jA.jpg', rating: 5.9 },
  "movie|metropolis|1927": { id: 19, type: 'movie', title: "Metropolis", year: 1927, poster: '/kr9wXRN23zLuWJIelahas1mtnYj.jpg', backdrop: '/eeMoFKxjjiCi6iep2GEZtSAMYIr.jpg', rating: 8.1 },
  "movie|night of the living dead|1968": { id: 10331, type: 'movie', title: "Night of the Living Dead", year: 1968, poster: '/cnVAhFo8S8tVQL91RKmK53ZoXUD.jpg', backdrop: '/5KtmBSqFtHY3I9t8lgH27Mc0bqY.jpg', rating: 7.6 },
  "movie|nosferatu|1922": { id: 653, type: 'movie', title: "Nosferatu", year: 1922, poster: '/zv7J85D8CC9qYagAEhPM63CIG6j.jpg', backdrop: '/cA9iGtvjRGJHzDBfrq48l0eyCvA.jpg', rating: 7.6 },
  "movie|agent 327 operation barbershop|2017": { id: 457784, type: 'movie', title: "Agent 327: Operation Barbershop", year: 2017, poster: '/tSIMZK9XZSIb1dL3iQeTESEZvHw.jpg', backdrop: '/aupI9kV5CawUp02XWnI2l7Ym9SH.jpg', rating: 6.9 },
  "movie|the general|1926": { id: 961, type: 'movie', title: "The General", year: 1926, poster: '/4NmV1Wei4LxT2lpjViCAScgCZLq.jpg', backdrop: '/mzox4HbcV9W42MH2dB1QsdDVGo3.jpg', rating: 7.9 },
  "movie|elephants dream|2006": { id: 9761, type: 'movie', title: "Elephants Dream", year: 2006, poster: '/9zROtU9TkpZQrOuEaMAp68FOWLK.jpg', backdrop: '/9bJDwuhza19HQcYA99FeslLYmUm.jpg', rating: 5.8 },
  "movie|charade|1963": { id: 4808, type: 'movie', title: "Charade", year: 1963, poster: '/qqaPjC5FQidtKY65jbAKZPiOTaS.jpg', backdrop: '/1Q1yTxHjadsLMf7yy9xABUH6zaT.jpg', rating: 7.7 },
  "movie|cosmos laundromat|2015": { id: 358332, type: 'movie', title: "Cosmos Laundromat", year: 2015, poster: '/5ZXi0oitpEgAdoJglFTc5SZF9nt.jpg', backdrop: '/f2wABsgj2lIR2dkDEfBZX8p4Iyk.jpg', rating: 6.4 },
  "movie|spring|2019": { id: 593048, type: 'movie', title: "Spring", year: 2019, poster: '/g5dSJtpoXYCSVx70srSAc3wqNFc.jpg', backdrop: '/lL04DVOu1b64Xoj1EuWHZdtcfaZ.jpg', rating: 7.6 },
};

function fakeHash(s) {
  let h = 2166136261, out = '';
  for (let r = 0; r < 5; r++) {
    for (const c of s + r) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}

const torrents = {};
seed.forEach(([name, size, progress, state, category, file], i) => {
  const hash = fakeHash(name);
  torrents[hash] = {
    name, size, total_size: size, progress, state, category, tags: '',
    dlspeed: 0, upspeed: 0, eta: 8640000,
    num_seeds: 0, num_complete: 40 + i * 7, num_leechs: 0, num_incomplete: 9 + i,
    ratio: progress === 1 ? 0.4 + i * 0.21 : 0.02 * i,
    added_on: now - (i + 1) * 5400, completion_on: progress === 1 ? now - i * 3000 : -1,
    save_path: 'D:\\Downloads\\', content_path: 'D:\\Downloads\\' + file,
    downloaded: size * progress, uploaded: size * progress * 0.4,
    amount_left: size * (1 - progress), tracker: 'udp://tracker.example.org:1337/announce',
    availability: progress < 1 ? 0.8 + (i % 4) * 0.45 : -1, seq_dl: false, time_active: (i + 2) * 3600,
    priority: state === 'queuedDL' ? 1 : 0,
    magnet_uri: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`,
  };
});
const filePrios = {};
const template = { ...Object.values(torrents)[0], dlspeed: 0, upspeed: 0, availability: 1, downloaded: 0, amount_left: 2 * GB }; // base for added torrents
const rechecks = new Map(); // hash -> { progress, state } to return to once the check is done

let rid = 0, last = 0, sent = null;
const server = { dl_info_speed: 0, up_info_speed: 0, free_space_on_disk: 412 * GB, connection_status: 'connected' };

function simulate() {
  const t = Date.now(), dt = last ? (t - last) / 1000 : 0;
  last = t;
  let down = 0, up = 0;
  for (const [hash, x] of Object.entries(torrents)) {
    const jitter = 0.7 + Math.random() * 0.6;
    if (x.state === 'downloading') {
      x.dlspeed = Math.round(6.5 * MB * jitter);
      x.upspeed = Math.round(180 * 1024 * jitter);
      x.num_seeds = 30; x.num_leechs = 6;
      x.progress = Math.min(1, x.progress + (x.dlspeed * dt) / x.size * 25);
      x.amount_left = x.size * (1 - x.progress);
      x.downloaded = x.size * x.progress;
      x.eta = Math.round(x.amount_left / x.dlspeed / 25);
      if (x.progress >= 1) { x.state = 'uploading'; x.completion_on = Math.floor(t / 1000); x.dlspeed = 0; x.eta = 8640000; }
    } else if (x.state === 'uploading') {
      x.dlspeed = 0; x.upspeed = Math.round(420 * 1024 * jitter); x.num_leechs = 3;
      x.uploaded += x.upspeed * dt; x.ratio = x.uploaded / x.size;
    } else if (x.state === 'checkingDL') {
      const back = rechecks.get(hash);
      x.dlspeed = 0; x.upspeed = 0;
      x.progress = Math.min(back ? back.progress : 1, x.progress + dt * (back ? 0.25 : 0.01));
      if (x.progress >= (back ? back.progress : 1)) endCheck(hash);
    } else {
      x.dlspeed = 0; x.upspeed = 0;
    }
    down += x.dlspeed; up += x.upspeed;
  }
  server.dl_info_speed = down; server.up_info_speed = up;
}

// Finish (or interrupt) a check and put the torrent back where it was.
function endCheck(hash) {
  const x = torrents[hash], back = rechecks.get(hash);
  rechecks.delete(hash);
  if (back) x.progress = back.progress;
  x.state = back ? back.state : 'uploading';
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const demo = {
  async version() { return 'v5.3.1 (demo)'; },
  async maindata() {
    await wait(60);
    simulate();
    rid++;
    if (!sent) {
      sent = clone(torrents);
      return {
        rid, full_update: true, torrents: clone(torrents), server_state: { ...server },
        categories: { Movies: { name: 'Movies', savePath: '' }, TV: { name: 'TV', savePath: '' }, Music: { name: 'Music', savePath: '' }, Software: { name: 'Software', savePath: '' }, Games: { name: 'Games', savePath: '' }, Books: { name: 'Books', savePath: '' } },
      };
    }
    const diff = {};
    const removed = Object.keys(sent).filter((h) => !torrents[h]);
    for (const [h, x] of Object.entries(torrents)) {
      const prev = sent[h];
      if (!prev) { diff[h] = clone(x); continue; }
      const patch = {};
      for (const k in x) if (x[k] !== prev[k]) patch[k] = x[k];
      if (Object.keys(patch).length) diff[h] = patch;
    }
    sent = clone(torrents);
    return { rid, torrents: diff, torrents_removed: removed, server_state: { ...server } };
  },
  async files(hash) {
    const x = torrents[hash];
    if (!x) return [];
    const base = x.content_path.split('\\').pop();
    const prio = (filePrios[hash] ||= {});
    const list = x.category === 'Music'
      ? Array.from({ length: 8 }, (_, i) => ({ index: i, name: `${x.name}/${String(i + 1).padStart(2, '0')} - Track ${i + 1}.flac`, size: x.size / 8, progress: x.progress, priority: 1 }))
      : [
        { index: 0, name: base, size: x.size * 0.98, progress: x.progress, priority: 1 },
        { index: 1, name: 'Subs/English.srt', size: 84 * 1024, progress: Math.min(1, x.progress * 1.3), priority: 1 },
        { index: 2, name: 'Sample/sample.mkv', size: x.size * 0.02, progress: 0, priority: 0 },
      ];
    return list.map((f) => (f.index in prio ? { ...f, priority: prio[f.index] } : f));
  },
  async filePrio(hash, ids, priority) {
    const prio = (filePrios[hash] ||= {});
    for (const id of ids) prio[id] = Number(priority);
    return '';
  },
  async start(hashes) { for (const h of hashes) { const x = torrents[h]; if (!x) continue; if (rechecks.has(h)) endCheck(h); x.state = x.progress >= 1 ? 'uploading' : x.size > 0 ? 'downloading' : 'metaDL'; } return ''; },
  async stop(hashes) { for (const h of hashes) { const x = torrents[h]; if (!x) continue; if (rechecks.has(h)) endCheck(h); x.state = x.progress >= 1 ? 'stoppedUP' : 'stoppedDL'; } return ''; },
  async remove(hashes) { for (const h of hashes) delete torrents[h]; return ''; },
  async recheck(hashes) {
    for (const h of hashes) {
      const x = torrents[h];
      if (!x || !x.size || rechecks.has(h)) continue; // nothing to check yet, or already checking
      const stopped = x.state.startsWith('stopped');
      rechecks.set(h, { progress: x.progress, state: x.progress >= 1 ? (stopped ? 'stoppedUP' : 'uploading') : stopped ? 'stoppedDL' : 'downloading' });
      x.state = 'checkingDL';
      x.progress = 0;
    }
    return '';
  },
  async reannounce() { return ''; },
  async setCategory(hashes, category) { for (const h of hashes) if (torrents[h]) torrents[h].category = category; return ''; },
  async add(fd) {
    const urls = String(fd.get('urls') || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const names = urls.map((u) => new URLSearchParams(u.split('?')[1]).get('dn'));
    for (const f of fd.getAll('torrents')) names.push(f.name.replace(/\.torrent$/i, ''));
    const paused = fd.get('stopped') === 'true';
    for (const given of names) {
      const name = given || 'New torrent ' + (Object.keys(torrents).length + 1);
      const hash = fakeHash(name + Math.random());
      torrents[hash] = { ...template, magnet_uri: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`, name, size: 2 * GB, total_size: 2 * GB, progress: 0, state: paused ? 'stoppedDL' : 'metaDL', category: fd.get('category') || '', added_on: Math.floor(Date.now() / 1000), completion_on: -1, content_path: 'D:\\Downloads\\' + name, ratio: 0, uploaded: 0 };
      setTimeout(() => { if (torrents[hash]?.state === 'metaDL') torrents[hash].state = 'downloading'; }, 2500);
    }
    return 'Ok.';
  },
  async logout() { location.href = 'login?demo'; },
};
