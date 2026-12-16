import { approve, cancelSend, edit, skip } from '@/lib/jackWork/actions';
import { gmailStatus, googleClient } from '@/lib/jackWork/connect';
import { readJsonBody, tooLarge } from '@/lib/jackWork/requestBody';
import { ownerFrom, withJack } from '@/lib/jackWork/server';
import type { JackItem } from '@/lib/jackWork/types';

const DAY_MS = 24 * 60 * 60_000;

// What the portal shows: cards waiting for the owner, mail in the outbox, and the last day's sends and stops.
const showing = (item: JackItem, now: number) =>
  item.status === 'waiting' || item.status === 'queued' || item.status === 'sending' || ((item.status === 'sent' || item.status === 'blocked') && item.updatedAt > now - DAY_MS);

export async function GET(request: Request) {
  const ownerId = await ownerFrom(request);
  if (!ownerId) return Response.json({ live: [], items: [], gmail: 'off' }, { status: 401 });
  const now = Date.now();
  const open = Boolean(googleClient(''));
  const payload = await withJack(async (store) => {
    const gmail = await gmailStatus(store, ownerId, open);
    const owner = await store.owner(ownerId);
    if (!owner) return { live: [], items: [], gmail };
    return { live: owner.live, items: (await store.items(ownerId)).filter((i) => showing(i, now)), gmail };
  });
  return Response.json(payload ?? { live: [], items: [], gmail: 'off' }, { headers: { 'Cache-Control': 'no-store' } });
}

type Body = { action?: string; id?: string; body?: string };

// Room for a 10,000-character edit even if every character is multi-byte.
const ITEMS_BODY_MAX_BYTES = 48_000;

export async function POST(request: Request) {
  const ownerId = await ownerFrom(request);
  if (!ownerId) return Response.json({ error: 'signin' }, { status: 401 });
  const body = await readJsonBody(request, ITEMS_BODY_MAX_BYTES);
  if (!body) return tooLarge();
  const input = body.json as Body | null;
  if (!input?.id || typeof input.id !== 'string') return Response.json({ error: 'bad request' }, { status: 400 });
  const id = input.id;
  const text = typeof input.body === 'string' ? input.body.slice(0, 10_000) : undefined;
  const now = Date.now();

  const result = await withJack((store) => {
    switch (input.action) {
      case 'approve': return approve(store, ownerId, id, now, text);
      case 'skip': return skip(store, ownerId, id, now);
      case 'cancel': return cancelSend(store, ownerId, id, now);
      case 'edit': return edit(store, ownerId, id, text ?? '', now);
      default: return Promise.resolve(null);
    }
  });
  if (result === null) return Response.json({ error: 'bad request' }, { status: 400 });
  return Response.json(result, { status: result.ok ? 200 : 409 });
}
