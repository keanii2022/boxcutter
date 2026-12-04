// Prototype server: the static site with caching off, plus POST /api/jack for the live chat and
// POST /api/plan, which keeps each visitor's plan (what they told Jack, the numbers he worked out,
// whether they booked) as a JSON file in prototype/leads/ for Keani and emails it to Keani through
// Resend once RESEND_API_KEY is in .env.local (see lead-mail.mjs).
// With no API key the route answers 503 and the page falls back to the mock Jack, so the site
// works the same either way. Put the key in prototype/.env.local (gitignored) as
// ANTHROPIC_API_KEY=... and restart.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { buildSystemPrompt, TOOLS } from './alley/jack/prompt.js';
import { estimate } from './alley/jack/estimate.js';
import { MESSAGE_CAP, LONG_CHAT_LINE, MAX_MESSAGE_CHARS } from './alley/jack/facts.js';
import { createLeadMail } from './lead-mail.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2]) || 8787;
const ROOT = path.resolve(process.argv[3] || path.join(here, 'alley'));
const MODEL = 'claude-haiku-5-5';
// Short chat replies; thinking shares this budget, so leave it room.
const MAX_TOKENS = 2000;
const MAX_TOOL_ROUNDS = 3;
// Backstop against one visitor (or a script) running up the bill; the real cap is the monthly
// spend limit in the Anthropic console.
const DAILY_MESSAGES_PER_IP = 120;
const DAILY_MESSAGES_TOTAL = 2000;
const LEADS_DIR = path.join(here, 'leads');
const PLAN_ID = /^[a-z0-9-]{8,40}$/;

loadEnvFile(path.join(here, '.env.local'));
const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const SYSTEM = buildSystemPrompt();
const SPANISH_SITE = `

The visitor is on the Spanish version of the site. Reply in natural, casual Latin American Spanish (tú), like a friendly local, never stiff or machine-translated. Keep plan names (Starter, Busy, Packed, No phone calls) and prices exactly as they are.`;
const leadMail = createLeadMail({
  apiKey: process.env.RESEND_API_KEY,
  to: process.env.LEAD_EMAIL_TO || 'keani@boxcuttersf.com',
  from: process.env.LEAD_EMAIL_FROM || 'Jack <onboarding@resend.dev>',
});
if (!process.env.RESEND_API_KEY) console.log('[mail] no RESEND_API_KEY, plans only save to prototype/leads/');
const usage = { day: today(), total: 0, byIp: new Map() };

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.hdr': 'application/octet-stream', '.ico': 'image/x-icon',
};

http.createServer((request, response) => {
  if (request.url === '/api/jack') {
    if (request.method !== 'POST') return send(response, 405, { error: 'POST only' });
    return handleJack(request, response).catch((error) => {
      console.error('[jack]', error);
      send(response, 503, { fallback: true });
    });
  }
  if (request.url === '/api/plan') {
    if (request.method !== 'POST') return send(response, 405, { error: 'POST only' });
    return savePlan(request, response).catch((error) => {
      console.error('[plan]', error);
      send(response, 500, { error: 'not saved' });
    });
  }
  serveStatic(request, response);
}).listen(PORT, '0.0.0.0', () => {
  console.log(`prototype on http://localhost:${PORT} · live Jack ${client ? 'ON' : 'off (mock)'}`);
});

async function handleJack(request, response) {
  // 200, not 503: no key is the expected state until Keani adds one, not an error.
  if (!client) return send(response, 200, { fallback: true });
  const body = JSON.parse(await readBody(request));
  const messages = cleanHistory(body.messages);
  if (!messages) return send(response, 400, { error: 'bad messages' });

  const visitorTurns = messages.filter((message) => message.role === 'user').length;
  if (visitorTurns > MESSAGE_CAP) return send(response, 200, { text: LONG_CHAT_LINE, book: true });
  if (!countMessage(request.socket.remoteAddress)) return send(response, 200, { text: LONG_CHAT_LINE, book: true });

  const reply = { text: '' };
  const conversation = [...messages];
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const result = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: 'low' },
      system: body.lang === 'es' ? SYSTEM + SPANISH_SITE : SYSTEM,
      tools: TOOLS,
      messages: conversation,
    });
    if (result.stop_reason === 'refusal') return send(response, 200, { text: "That's outside what I handle. Want to grab a time with Keani instead?", book: true });

    const text = result.content.filter((block) => block.type === 'text').map((block) => block.text).join(' ').trim();
    if (text) reply.text = reply.text ? `${reply.text} ${text}` : text;
    const toolCalls = result.content.filter((block) => block.type === 'tool_use');
    if (result.stop_reason !== 'tool_use' || toolCalls.length === 0) break;

    conversation.push({ role: 'assistant', content: result.content });
    const toolResults = toolCalls.map((call) => {
      if (call.name === 'estimate') {
        reply.estimate = estimate(call.input);
        return { type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(reply.estimate) };
      }
      if (call.name === 'offer_booking') {
        reply.book = true;
        reply.summary = String(call.input.summary || '').slice(0, 200);
        return { type: 'tool_result', tool_use_id: call.id, content: 'The booking form is now showing under your message. Say one short line to hand off.' };
      }
      return { type: 'tool_result', tool_use_id: call.id, content: 'Unknown tool', is_error: true };
    });
    conversation.push({ role: 'user', content: toolResults });
  }
  if (!reply.text) reply.text = reply.book ? "Let's get you a time with Keani." : 'Sorry, say that one more time?';
  send(response, 200, reply);
}

// Only plain text turns from the page; trimmed, capped, and starting with the visitor.
function cleanHistory(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MESSAGE_CAP * 2 + 2) return null;
  const messages = raw
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    .map((message) => ({ role: message.role, content: message.content.trim().slice(0, MAX_MESSAGE_CHARS) }))
    .filter((message) => message.content);
  while (messages.length && messages[0].role !== 'user') messages.shift();
  return messages.length && messages.at(-1).role === 'user' ? messages : null;
}

function countMessage(ip) {
  if (usage.day !== today()) Object.assign(usage, { day: today(), total: 0, byIp: new Map() });
  const used = usage.byIp.get(ip) ?? 0;
  if (used >= DAILY_MESSAGES_PER_IP || usage.total >= DAILY_MESSAGES_TOTAL) return false;
  usage.byIp.set(ip, used + 1);
  usage.total += 1;
  return true;
}

function serveStatic(request, response) {
  const urlPath = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  let filePath = path.join(ROOT, urlPath);
  if (!filePath.startsWith(ROOT)) return send(response, 403, { error: 'nope' });
  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    fs.readFile(filePath, (readError, data) => {
      if (readError) return send(response, 404, { error: 'not found' });
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(data);
    });
  });
}

// One file per visitor, rewritten as the plan grows, so the newest version is always the one on disk.
async function savePlan(request, response) {
  const body = JSON.parse(await readBody(request));
  if (!PLAN_ID.test(String(body.id))) return send(response, 400, { error: 'bad id' });
  const record = {
    savedAt: new Date().toISOString(),
    booked: Boolean(body.booked),
    lang: body.lang === 'es' ? 'es' : 'en',
    plan: body.plan ?? {},
    facts: body.facts ?? {},
    transcript: Array.isArray(body.transcript) ? body.transcript.slice(-80) : [],
  };
  await fs.promises.mkdir(LEADS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(LEADS_DIR, `${body.id}.json`), JSON.stringify(record, null, 2));
  console.log(`[plan] ${body.id}${record.booked ? ' · booked' : ''} · ${record.plan.Name ?? 'no name'}`);
  leadMail.note(body.id, record);
  send(response, 200, { saved: true });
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

function today() {
  return new Date().toISOString().slice(0, 10);
}
