// Local preview server that mimics how qBittorrent serves an alternative WebUI:
//   "/"      -> private/index.html (the app; add ?demo to use fake torrents)
//   "/login" -> public/index.html  (the sign-in page)
//   any other path is looked up in private/ first, then public/.
// Run: node dev-server.mjs   (then open http://localhost:5178/?demo)
// Only this computer can reach it. To try it from a phone on your network, set HOST=0.0.0.0.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5178;
const host = process.env.HOST || '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

// Checks the final path, so "..", encoded slashes and Windows backslashes can't leave the folder.
function inside(folder, path) {
  const base = join(root, folder);
  const file = join(base, path);
  return file.startsWith(base + sep) ? file : null;
}

createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
  catch { res.writeHead(400).end(); return; } // malformed URL
  const candidates = path === '/' ? [inside('private', 'index.html')]
    : path === '/login' ? [inside('public', 'index.html')]
    : [inside('private', path), inside('public', path)];
  for (const file of candidates.filter(Boolean)) {
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
      return;
    } catch {}
  }
  res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
}).listen(port, host, () => console.log(`SeedShelf preview on http://localhost:${port}/?demo`));
