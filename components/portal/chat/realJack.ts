'use client';

// A real owner's chat goes to the server, which answers from their own mail and quotes (lib/jackWork/chat.ts).
// The sample business keeps its scripted chat in mockJack.ts.
import type { ChatQuote } from '@/lib/jackWork/chat';
import { auth, realSignIn } from '@/lib/portal/auth';
import { chatReplyLine } from '@/lib/portal/chatReply';
import { getLang } from '@/lib/portal/lang';
import { formatMoney, totalsOf } from '@/lib/portal/tools/quote';
import type { ChatMessage, PortalState } from '@/lib/portal/types';

const HISTORY_TURNS = 12;

export const realQuickReplies = (tx: (en: string, es: string) => string) => [
  tx('What needs me?', '¿Qué me toca?'),
  tx('Any new leads?', '¿Hay clientes nuevos?'),
  tx('Draft a reply to the last lead', 'Escribe una respuesta al último cliente nuevo'),
];

function quotesOf(state: PortalState): ChatQuote[] {
  return (state.freeTools?.quotes ?? [])
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40)
    .map((q) => ({
      number: q.number,
      customer: q.customer.name,
      email: q.customer.email,
      total: formatMoney(totalsOf(q).total),
      status: q.status ?? 'saved',
      createdAt: q.createdAt.slice(0, 10),
      sentAt: q.sentAt?.slice(0, 10) ?? null,
    }));
}

async function authHeaders(): Promise<HeadersInit> {
  if (!realSignIn) return {};
  const { data } = await auth().getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

/** Jack's answer, always a line to show: a failed request becomes an honest one, never a silent drop. */
export async function askRealJack(question: string, earlier: ChatMessage[], state: PortalState): Promise<string> {
  const lang = getLang();
  let status: number | null = null;
  let body: unknown = null;
  try {
    const res = await fetch('/api/jack-work/chat', {
      method: 'POST',
      headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        lang,
        history: earlier.slice(-HISTORY_TURNS).map((m) => ({ from: m.from, text: m.text })),
        quotes: quotesOf(state),
      }),
    });
    status = res.status;
    body = await res.json();
  } catch {
    // Offline, or the server answered with something that isn't JSON: falls through to the honest line.
  }
  return chatReplyLine(status, body, lang === 'es' ? 'es' : 'en');
}
