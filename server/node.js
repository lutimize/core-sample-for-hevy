// Plain Node server for local use or any host that runs Node: serves dist/ and the auth routes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleAuth } from './auth.js';

const here = fileURLToPath(new URL('..', import.meta.url));
const root = join(here, 'dist');
const { headers: rules } = JSON.parse(await readFile(join(here, 'vercel.json'), 'utf8'));
const security = Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value]));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/auth/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const out = await handleAuth(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.statusCode = out.status;
      for (const [k, v] of out.headers) res.appendHeader(k, v);
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    let path = normalize(decodeURIComponent(url.pathname));
    if (path.endsWith(sep)) path += 'index.html';
    if (!extname(path)) path += '.html';
    const file = join(root, path);
    if (!file.startsWith(root + sep)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { ...security, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});
server.listen(Number(process.env.PORT) || 4173, process.env.HOST ?? '127.0.0.1', () => console.log(`http://localhost:${server.address().port}`));
