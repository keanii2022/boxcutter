import Anthropic from '@anthropic-ai/sdk';
import { costUsd } from '@/lib/server/guard/limits';
import { jackChat, type ChatLang, type ChatModel, type ChatQuote, type ChatTurn } from '@/lib/jackWork/chat';
import { DRAFT_MAX_TOKENS, DRAFT_MODEL } from '@/lib/jackWork/prompt';
import { isPlainAddress } from '@/lib/jackWork/address';
import { readJsonBody, tooLarge } from '@/lib/jackWork/requestBody';
import { ownerFrom, withJack } from '@/lib/jackWork/server';

const DRAFT_TOOL = {
  name: 'draft_email',
  description: "Puts an email draft in the owner's Needs you. It waits for their OK; nothing is sent.",
  input_schema: {
    type: 'object' as const,
    properties: {
      ref: { type: 'string', description: 'Who it is for: a ref from the data, like j1 or q2.' },
      body: { type: 'string', description: 'The email body, written as the business.' },
    },
    required: ['ref', 'body'],
  },
};

// Null without an API key: the chat answers with an honest line instead.
function claudeChat(): ChatModel | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic();
  return {
    async answer({ system, context, history, question }) {
      const response = await client.beta.messages.create({
        model: DRAFT_MODEL,
        max_tokens: DRAFT_MAX_TOKENS,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: `${system}\n\n${context}`,
        tools: [DRAFT_TOOL],
        messages: [
          ...history.map((turn) => ({ role: turn.from === 'you' ? ('user' as const) : ('assistant' as const), content: turn.text })),
          { role: 'user' as const, content: question },
        ],
      });
      const usd = costUsd(response.usage);
      if (response.stop_reason === 'refusal') return { text: '', draft: null, usd };
      const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n').trim();
      const call = response.content.find((block) => block.type === 'tool_use' && block.name === DRAFT_TOOL.name);
      const input = call?.type === 'tool_use' ? (call.input as { ref?: unknown; body?: unknown }) : null;
      const draft = input && typeof input.ref === 'string' && typeof input.body === 'string' ? { ref: input.ref, body: input.body } : null;
      return { text, draft, usd };
    },
  };
}

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

// Question, 12 turns and 40 quotes fit in well under this.
const CHAT_BODY_MAX_BYTES = 64_000;

// The API needs turns to alternate starting with the owner, so stray leading or doubled turns are merged away.
function readHistory(raw: unknown): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const entry of Array.isArray(raw) ? raw.slice(-12) : []) {
    const from = entry?.from === 'jack' ? 'jack' : entry?.from === 'you' ? 'you' : null;
    const text = str(entry?.text, 1000).trim();
    if (!from || !text) continue;
    if (turns.length === 0 && from === 'jack') continue;
    const last = turns[turns.length - 1];
    if (last?.from === from) last.text = `${last.text}\n${text}`;
    else turns.push({ from, text });
  }
  if (turns[turns.length - 1]?.from === 'you') turns.pop();
  return turns;
}

// The chat can draft to a quote's email, so anything but one plain address is dropped.
function plainEmail(value: unknown) {
  const email = str(value, 254).trim();
  return isPlainAddress(email) ? email : '';
}

const STATUSES =new Set<ChatQuote['status']>(['saved', 'sent', 'accepted', 'lost']);

function readQuotes(raw: unknown): ChatQuote[] {
  return (Array.isArray(raw) ? raw.slice(0, 40) : []).map((q) => ({
    number: str(q?.number, 20),
    customer: str(q?.customer, 80),
    email: plainEmail(q?.email),
    total: str(q?.total, 30),
    status: STATUSES.has(q?.status) ? q.status : 'saved',
    createdAt: str(q?.createdAt, 10),
    sentAt: str(q?.sentAt, 10) || null,
  }));
}

export async function POST(request: Request) {
  const ownerId = await ownerFrom(request);
  if (!ownerId) return Response.json({ error: 'signin' }, { status: 401 });
  const body = await readJsonBody(request, CHAT_BODY_MAX_BYTES);
  if (!body) return tooLarge();
  const input = body.json as Record<string, unknown> | null;
  const question = str(input?.question, 1000).trim();
  if (!question) return Response.json({ error: 'bad request' }, { status: 400 });
  const lang: ChatLang = input?.lang === 'es' ? 'es' : 'en';

  const result = await withJack((store) =>
    jackChat({ store, model: claudeChat(), ownerId, lang, question, history: readHistory(input?.history), quotes: readQuotes(input?.quotes), now: Date.now() }),
  );
  return Response.json(result ?? { reply: lang === 'es' ? 'Ahora mismo no puedo revisar tu cuenta. Inténtalo más tarde.' : "I can't reach your account right now. Try again later.", item: null }, { headers: { 'Cache-Control': 'no-store' } });
}
