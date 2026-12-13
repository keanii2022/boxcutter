// Jack's chat and the visitor's plan, shared by the Mac prototype server (server.mjs) and the live
// site's routes (app/api/jack, app/api/plan), so both answer the same way.
// With no ANTHROPIC_API_KEY Jack answers { fallback: true } and the page uses the mock Jack, so the
// site works the same either way. With no RESEND_API_KEY plans aren't emailed.
import Anthropic from '@anthropic-ai/sdk';
import { buildSystemPrompt, TOOLS } from './alley/jack/prompt.js';
import { estimate } from './alley/jack/estimate.js';
import { MESSAGE_CAP, LONG_CHAT_LINE, STARTER_MESSAGE_CAP, STARTER_LONG_LINE, MAX_MESSAGE_CHARS } from './alley/jack/facts.js';
import { createLeadMail } from './lead-mail.mjs';

const MODEL = 'claude-sonnet-5-5';
// Short chat replies; thinking shares this budget, so leave it room.
const MAX_TOKENS = 2000;
const MAX_TOOL_ROUNDS = 3;
// Backstop against one visitor (or a script) running up the bill; the real cap is the monthly
// spend limit in the Anthropic console.
const DAILY_MESSAGES_PER_IP = 40;
// A person can't type and read faster than this; anything quicker is a script hammering the route.
const MIN_GAP_MS = 1500;
// Jack calls the strike tool when someone is clearly messing with him. The second strike closes the
// chat for the day on that device (and from then on the route answers without calling the model).
const STRIKES_TO_LOCK = 2;
const LINES = {
  en: {
    slow: 'One sec, still reading your last one.',
    locked: "I'm here for your business stuff. If you want to talk shop, grab a time with Keani.",
    selfCheck: "I'm Jack, the helper BoxCutter builds. What's going on with your business?",
    refusal: "That's outside what I handle. Want to grab a time with Keani instead?",
    toBooking: "Let's get you a time with Keani.",
    again1: 'Sorry, say that one more time?',
    long: LONG_CHAT_LINE,
    starterLong: STARTER_LONG_LINE,
    again: (name) => `Hey ${name}, is that you again? 👀 If not, my bad. What can I help you with?`,
    caught: (name) => `Nice try, ${name}. The chat's closed for today. If you want to talk business for real, grab a time with Keani.`,
  },
  es: {
    slow: 'Un segundo, todavía estoy leyendo tu último mensaje.',
    locked: 'Yo estoy aquí para lo de tu negocio. Si quieres hablar de eso, agarra una hora con Keani.',
    selfCheck: 'Soy Jack, el ayudante que hace BoxCutter. ¿Qué está pasando con tu negocio?',
    refusal: 'Eso no lo manejo yo. ¿Quieres agendar una hora con Keani?',
    toBooking: 'Vamos a agendarte una hora con Keani.',
    again1: 'Perdón, ¿me lo repites?',
    long: 'Esta conversación ya va larga. Agendemos una llamada para ayudarte mejor.',
    starterLong: 'Me encantó escuchar esto, y merece una plática de verdad. Agenda con Keani para platicarlo. Tu plan ya va en camino.',
    again: (name) => `Oye ${name}, ¿otra vez tú? 👀 Si no, perdón. ¿En qué te ayudo?`,
    caught: (name) => `Buen intento, ${name}. El chat ya cerró por hoy. Si quieres hablar de negocios en serio, agenda con Keani.`,
  },
};
// The instructions say Jack never calls himself these; this is the backstop in code.
const SELF_WORDS = /\b(AIs?|A\.I\.|IA|bots?|chatbots?|robots?|LLMs?|language models?|modelos? de lenguaje|inteligencia artificial|artificial intelligence)(?=$|[^\p{L}])/iu;
const CHAT_ID = /^[a-z0-9-]{8,40}$/;
const DAILY_MESSAGES_TOTAL = 2000;
const PLAN_ID = /^[a-z0-9-]{8,40}$/;
const INVISIBLE = /[\u200B-\u200F\u2028-\u202F\u2060-\u206F\uFEFF]/g;
// The page saves a plan a couple of seconds after each change, so faster than this is a script.
const MIN_PLAN_GAP_MS = 1000;
const DAILY_PLAN_MAILS_PER_IP = 12;
const DAILY_PLAN_MAILS_TOTAL = 30;
const MAX_PLAN_FIELDS = 20;
const MAX_FIELD_CHARS = 300;
const MAX_TRANSCRIPT_LINES = 80;

const SYSTEM = buildSystemPrompt();
const STARTER_SYSTEM = buildSystemPrompt({ starting: true });
// Tools + the English prompt are the same for every visitor, so they get their own cache breakpoint and
// every chat shares one cached copy. The Spanish note goes after it so it doesn't split that cache.
function systemBlocks(starting, lang) {
  const blocks = [{ type: 'text', text: starting ? STARTER_SYSTEM : SYSTEM, cache_control: { type: 'ephemeral' } }];
  if (lang === 'es') blocks.push({ type: 'text', text: SPANISH_SITE.trim() });
  return blocks;
}
const SPANISH_SITE = `

The visitor is on the Spanish version of the site. Reply in natural, casual Latin American Spanish (tú), like a friendly local, never stiff or machine-translated. Keep the names Jack and Jacques and the prices exactly as they are.`;

// Usage limits live in memory: on the live site each server instance keeps its own count, so they
// slow a script down rather than stop it. The real cap is the monthly spend limit in the Anthropic console.
// meter (optional, live site): books each message in the database so the caps hold across server
// instances, and logs what it cost. claim(ip) gives a ticket, null when over a cap, undefined when
// the database is down (the in-memory caps still apply).
/** @param {{ env?: NodeJS.ProcessEnv, saveRecord?: Function, log?: typeof console.log, meter?: { claim: (ip: string) => Promise<number | null | undefined>, record: (ticket: number, usage: object) => Promise<void>, release: (ticket: number) => Promise<void> } }} [options] */
export function createJackApi({ env = process.env, saveRecord, log = console.log, meter } = {}) {
  const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;
  const leadMail = createLeadMail({
    apiKey: env.RESEND_API_KEY,
    to: env.LEAD_EMAIL_TO || 'keani@boxcuttersf.com',
    from: env.LEAD_EMAIL_FROM || 'Jack <onboarding@resend.dev>',
    log,
  });
  const usage = { day: today(), total: 0, byIp: new Map(), lastAt: new Map(), strikes: new Map(), lockedNames: new Map(), planAt: new Map(), plansMailed: new Map(), mailsTotal: 0 };

  async function jack(body, ip) {
    // 200, not 503: no key is the expected state until Keani adds one, not an error.
    if (!client) return [200, { fallback: true }];
    const messages = cleanHistory(body?.messages);
    if (!messages) return [400, { error: 'bad messages' }];

    const lines = LINES[body.lang === 'es' ? 'es' : 'en'];
    // The page keeps one id per device per day, so a reload doesn't wipe a lock.
    const chatId = typeof body.chatId === 'string' && CHAT_ID.test(body.chatId) ? body.chatId : ip;
    const name = firstName(body.name);
    const starting = body.who === 'starting';
    resetUsageDaily();
    if ((usage.strikes.get(chatId) ?? 0) >= STRIKES_TO_LOCK) return [200, { text: lines.locked, book: true, locked: true }];

    // Someone got locked out on this network today and now a fresh device id shows up (cleared the
    // page, private tab). Same name: it's them, stay closed. Different name: could be them or someone
    // else on the same Wi-Fi, so ask playfully and carry on with one strike already used.
    const lockedName = usage.lockedNames.get(ip);
    if (lockedName && !usage.strikes.has(chatId)) {
      if (name && name.toLowerCase() === lockedName.toLowerCase()) {
        usage.strikes.set(chatId, STRIKES_TO_LOCK);
        return [200, { text: lines.caught(lockedName), book: true, locked: true }];
      }
      usage.strikes.set(chatId, 1);
      return [200, { text: lines.again(lockedName) }];
    }

    const visitorTurns = messages.filter((message) => message.role === 'user').length;
    if (visitorTurns > (starting ? STARTER_MESSAGE_CAP : MESSAGE_CAP)) return [200, { text: starting ? lines.starterLong : lines.long, book: true }];
    const now = Date.now();
    if (now - (usage.lastAt.get(ip) ?? 0) < MIN_GAP_MS) return [200, { text: lines.slow }];
    usage.lastAt.set(ip, now);
    if (!countMessage(ip)) return [200, { text: starting ? lines.starterLong : lines.long, book: true }];
    const ticket = meter ? await meter.claim(ip) : undefined;
    if (ticket === null) return [200, { text: starting ? lines.starterLong : lines.long, book: true }];

    const reply = { text: '' };
    const conversation = [...messages];
    const spent = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
    try {
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const result = await client.messages.create({
          model: MODEL,
          max_tokens: MAX_TOKENS,
          output_config: { effort: 'low' },
          system: systemBlocks(starting, body.lang),
          tools: TOOLS,
          messages: conversation,
          // Caches the growing conversation, so each tool round and the visitor's next message reread it cheaply.
          cache_control: { type: 'ephemeral' },
        });
        const { cache_read_input_tokens: cacheRead = 0, cache_creation_input_tokens: cacheWrite = 0, input_tokens: fresh = 0, output_tokens: out = 0 } = result.usage ?? {};
        Object.assign(spent, { input_tokens: spent.input_tokens + fresh, output_tokens: spent.output_tokens + out, cache_creation_input_tokens: spent.cache_creation_input_tokens + (cacheWrite ?? 0), cache_read_input_tokens: spent.cache_read_input_tokens + (cacheRead ?? 0) });
        log(`[jack] tokens · cache read ${cacheRead} · cache write ${cacheWrite} · uncached ${fresh}`);
        if (result.stop_reason === 'refusal') return [200, { text: lines.refusal, book: true }];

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
          if (call.name === 'strike') {
            const strikes = (usage.strikes.get(chatId) ?? 0) + 1;
            usage.strikes.set(chatId, strikes);
            console.log(`[jack] strike ${strikes} · ${String(call.input.reason || '').slice(0, 120)}`);
            if (strikes >= STRIKES_TO_LOCK) {
              reply.locked = true;
              if (name) usage.lockedNames.set(ip, name);
            }
            return { type: 'tool_result', tool_use_id: call.id, content: strikes >= STRIKES_TO_LOCK ? 'Second strike: the chat is closing. Say nothing more.' : 'First strike noted. Steer back to their business in one friendly line.' };
          }
          if (call.name === 'offer_booking') {
            reply.book = true;
            reply.summary = String(call.input.summary || '').slice(0, 200);
            return { type: 'tool_result', tool_use_id: call.id, content: 'The booking form is now showing under your message. Say one short line to hand off.' };
          }
          return { type: 'tool_result', tool_use_id: call.id, content: 'Unknown tool', is_error: true };
        });
        if (reply.locked || (reply.book && reply.text)) break;
        conversation.push({ role: 'user', content: toolResults });
      }
    } finally {
      // A model call that failed before answering gives the message back to the visitor's cap.
      if (ticket) await (spent.output_tokens ? meter.record(ticket, spent) : meter.release(ticket));
    }
    if (reply.locked) return [200, { text: lines.locked, book: true, locked: true }];
    if (SELF_WORDS.test(reply.text)) reply.text = lines.selfCheck;
    if (!reply.text) reply.text = reply.book ? lines.toBooking : lines.again1;
    return [200, reply];
  }

  // The plan they built with Jack. A final save (they booked, or they're leaving the page) emails
  // it to Keani; saveRecord, when given, keeps every version (the Mac server writes them to disk).
  async function plan(body, ip) {
    if (typeof body?.id !== 'string' || !PLAN_ID.test(body.id)) return [400, { error: 'bad id' }];
    resetUsageDaily();
    const now = Date.now();
    if (body.final !== true && now - (usage.planAt.get(body.id) ?? 0) < MIN_PLAN_GAP_MS) return [429, { error: 'slow down' }];
    usage.planAt.set(body.id, now);
    const record = {
      savedAt: new Date().toISOString(),
      booked: body.booked === true,
      lang: body.lang === 'es' ? 'es' : 'en',
      plan: cappedFields(body.plan),
      facts: cappedFields(body.facts),
      transcript: cappedTranscript(body.transcript),
    };
    // Each final save is an email, so one network, and the site as a whole, gets only so many a day.
    let final = body.final === true;
    if (final) {
      const mails = usage.plansMailed.get(ip) ?? 0;
      if (mails >= DAILY_PLAN_MAILS_PER_IP || usage.mailsTotal >= DAILY_PLAN_MAILS_TOTAL) final = false;
      else {
        usage.plansMailed.set(ip, mails + 1);
        usage.mailsTotal += 1;
      }
    }
    await saveRecord?.(body.id, record);
    log(`[plan] ${body.id}${record.booked ? ' · booked' : ''}${final ? ' · final' : ''} · ${String(record.plan.Name ?? 'no name').replace(/\s+/g, ' ')}`);
    const mailed = final ? await leadMail.send(body.id, record) : false;
    return [200, { saved: true, mailed }];
  }

  function resetUsageDaily() {
    if (usage.day !== today()) Object.assign(usage, { day: today(), total: 0, byIp: new Map(), lastAt: new Map(), strikes: new Map(), lockedNames: new Map(), planAt: new Map(), plansMailed: new Map(), mailsTotal: 0 });
  }

  function countMessage(ip) {
    const used = usage.byIp.get(ip) ?? 0;
    if (used >= DAILY_MESSAGES_PER_IP || usage.total >= DAILY_MESSAGES_TOTAL) return false;
    usage.byIp.set(ip, used + 1);
    usage.total += 1;
    return true;
  }

  return { jack, plan, live: Boolean(client), mailing: leadMail.enabled };
}

// Plan and facts: a few short label/value pairs, nothing nested, so an email can't be stuffed.
function cappedFields(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw)
    .filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value))
    .slice(0, MAX_PLAN_FIELDS)
    .map(([label, value]) => [String(label).slice(0, 40), withoutCardNumbers(String(value).slice(0, MAX_FIELD_CHARS))]));
}

function cappedTranscript(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-MAX_TRANSCRIPT_LINES)
    .filter((line) => line && typeof line.text === 'string')
    .map((line) => ({ from: line.from === 'you' ? 'you' : 'jack', text: withoutCardNumbers(line.text.slice(0, MAX_MESSAGE_CHARS)) }));
}

// People sometimes paste a card number into the chat; it shouldn't land in an email or on disk.
// The checksum keeps long phone numbers (some countries' run to 13 digits) from being caught.
function withoutCardNumbers(text) {
  return text.replace(/\b\d(?:[ -]?\d){12,18}\b/g, (match) => (passesLuhn(match.replace(/\D/g, '')) ? '[card number removed]' : match));
}

function passesLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

// Only plain text turns from the page; trimmed, capped, and starting with the visitor.
function cleanHistory(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > STARTER_MESSAGE_CAP * 2 + 2) return null;
  const messages = raw
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    .map((message) => ({ role: message.role, content: message.content.replace(INVISIBLE, '').trim().slice(0, MAX_MESSAGE_CHARS) }))
    .filter((message) => message.content);
  while (messages.length && messages[0].role !== 'user') messages.shift();
  return messages.length && messages.at(-1).role === 'user' ? messages : null;
}

// The first name they gave the page, letters only, for "is that you again?". Kept in memory for
// the day, never written anywhere.
function firstName(raw) {
  const word = String(raw || '').replace(/[^\p{L}\p{M}' -]/gu, '').trim().split(/\s+/)[0] || '';
  return word.slice(0, 24);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}
