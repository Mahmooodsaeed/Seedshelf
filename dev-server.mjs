// Local preview server that mimics how qBittorrent serves an alternative WebUI:
//   "/"      -> private/index.html (the app; add ?demo to use fake torrents)
//   "/login" -> public/index.html  (the sign-in page)
//   any other path is looked up in private/ first, then public/.
// Run: node dev-server.mjs   (then open http://localhost:5178/?demo)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5178;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.split('/').includes('..')) { res.writeHead(400).end(); return; }
  const candidates = path === '/' ? ['private/index.html']
    : path === '/login' ? ['public/index.html']
    : ['private' + path, 'public' + path];
  for (const rel of candidates) {
    try {
      const body = await readFile(join(root, normalize(rel)));
      res.writeHead(200, { 'content-type': types[extname(rel)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
      return;
    } catch {}
  }
  res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
}).listen(port, () => console.log(`SeedShelf preview on http://localhost:${port}/?demo`));
