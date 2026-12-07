// Prototype server for the Mac: the static site with caching off, plus POST /api/jack and
// POST /api/plan from jack-api.mjs (the live site's routes use the same module). Every plan version
// is also kept as a JSON file in prototype/leads/ for Keani. Keys go in prototype/.env.local
// (gitignored): ANTHROPIC_API_KEY, RESEND_API_KEY, LEAD_EMAIL_TO. Restart after changing it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJackApi } from './jack-api.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2]) || 8787;
const ROOT = path.resolve(process.argv[3] || path.join(here, 'alley'));
const LEADS_DIR = path.join(here, 'leads');

loadEnvFile(path.join(here, '.env.local'));
const api = createJackApi({
  saveRecord: async (id, record) => {
    await fs.promises.mkdir(LEADS_DIR, { recursive: true });
    await fs.promises.writeFile(path.join(LEADS_DIR, `${id}.json`), JSON.stringify(record, null, 2));
  },
});
if (!api.mailing) console.log('[mail] no RESEND_API_KEY, plans only save to prototype/leads/');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.hdr': 'application/octet-stream', '.ico': 'image/x-icon',
};

const ROUTES = { '/api/jack': api.jack, '/api/plan': api.plan };

http.createServer((request, response) => {
  const route = ROUTES[request.url];
  if (!route) return serveStatic(request, response);
  if (request.method !== 'POST') return send(response, 405, { error: 'POST only' });
  readBody(request)
    .then((raw) => route(JSON.parse(raw), request.socket.remoteAddress))
    .then(([status, payload]) => send(response, status, payload))
    .catch((error) => {
      console.error(request.url, error);
      send(response, request.url === '/api/jack' ? 503 : 500, request.url === '/api/jack' ? { fallback: true } : { error: 'not saved' });
    });
}).listen(PORT, '0.0.0.0', () => {
  console.log(`prototype on http://localhost:${PORT} · live Jack ${api.live ? 'ON' : 'off (mock)'}`);
});

function serveStatic(request, response) {
  const urlPath = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let filePath = path.join(ROOT, urlPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) return send(response, 403, { error: 'nope' });
  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    fs.readFile(filePath, (readError, data) => {
      if (readError) return send(response, 404, { error: 'not found' });
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(data);
    });
  });
}

function send(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let data = '';
    request.on('data', (chunk) => {
      data += chunk;
      if (data.length > 64_000) request.destroy();
    });
    request.on('end', () => resolve(data));
    request.on('error', reject);
  });
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}
