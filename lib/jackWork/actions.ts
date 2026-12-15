import type { Draft } from '../agent/config.ts';
import { OUTBOX_HOLD_MS, type OutboxItem } from '../agent/outbox.ts';
import { decideSend } from '../agent/rules.ts';
import type { JackItem, JackStore } from './types.ts';

const DAY_MS = 24 * 60 * 60_000;

export type ActionResult = { ok: true; item: JackItem } | { ok: false; reason: 'not-found' | 'not-waiting' | 'not-queued' | 'empty' | 'too-late' };

async function find(store: JackStore, ownerId: string, id: string) {
  return (await store.items(ownerId)).find((i) => i.id === id) ?? null;
}

const asDraft = (item: JackItem): Draft => ({ id: item.id, to: [item.to], body: item.body, attachments: [], ownerApproved: true });

/** The owner said OK: the send rules get a last look, then it waits out the hold in the outbox. */
export async function approve(store: JackStore, ownerId: string, id: string, now: number, editedBody?: string): Promise<ActionResult> {
  const item = await find(store, ownerId, id);
  if (!item) return { ok: false, reason: 'not-found' };
  if (item.status !== 'waiting') return { ok: false, reason: 'not-waiting' };
  const body = (editedBody ?? item.body).trim();
  if (!body) return { ok: false, reason: 'empty' };
  const owner = await store.owner(ownerId);
  if (!owner) return { ok: false, reason: 'not-found' };

  const all = await store.items(ownerId);
  // Queued mail counts toward the hourly and daily caps the same as sent mail.
  const outbox: OutboxItem[] = all
    .filter((i) => i.status === 'queued' || i.status === 'sending')
    .map((i) => ({ draft: asDraft(i), queuedAt: i.updatedAt, sendAt: i.sendAt ?? now, approvedBy: i.approvedBy ?? { by: 'owner' }, status: 'queued', closedAt: null }));
  const decision = decideSend({ ...asDraft(item), body }, owner.config, {
    now,
    log: await store.sendLog(ownerId, now - DAY_MS),
    outbox,
    wroteIn: item.replyTo ? [item.to] : [],
    optedOut: [],
  });

  const next: JackItem = decision.outcome === 'send-after-hold'
    ? { ...item, body, status: 'queued', sendAt: Math.max(decision.sendAt, now + OUTBOX_HOLD_MS), approvedBy: decision.approvedBy, note: decision.reason, updatedAt: now }
    : { ...item, body, status: 'blocked', note: decision.reason, updatedAt: now };
  await store.saveItem(next);
  return { ok: true, item: next };
}

/** Pulls an approved message back out of the outbox before it goes. It lands in Needs you again. */
export async function cancelSend(store: JackStore, ownerId: string, id: string, now: number): Promise<ActionResult> {
  const item = await find(store, ownerId, id);
  if (!item) return { ok: false, reason: 'not-found' };
  if (item.status !== 'queued') return { ok: false, reason: 'not-queued' };
  if (!(await store.claimItem(ownerId, id, 'queued', 'waiting'))) return { ok: false, reason: 'too-late' };
  const next: JackItem = { ...item, status: 'waiting', sendAt: null, approvedBy: null, note: null, updatedAt: now };
  await store.saveItem(next);
  return { ok: true, item: next };
}

export async function skip(store: JackStore, ownerId: string, id: string, now: number): Promise<ActionResult> {
  const item = await find(store, ownerId, id);
  if (!item) return { ok: false, reason: 'not-found' };
  if (item.status !== 'waiting') return { ok: false, reason: 'not-waiting' };
  const next: JackItem = { ...item, status: 'skipped', updatedAt: now };
  await store.saveItem(next);
  return { ok: true, item: next };
}

export async function edit(store: JackStore, ownerId: string, id: string, body: string, now: number): Promise<ActionResult> {
  const item = await find(store, ownerId, id);
  if (!item) return { ok: false, reason: 'not-found' };
  if (item.status !== 'waiting') return { ok: false, reason: 'not-waiting' };
  if (!body.trim()) return { ok: false, reason: 'empty' };
  const next: JackItem = { ...item, body: body.trim(), updatedAt: now };
  await store.saveItem(next);
  return { ok: true, item: next };
}
