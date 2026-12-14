import type { ClientConfig, Draft } from './config.ts';
import { onDoNotContact } from './contacts.ts';
import type { Decision } from './rules.ts';
import { appendSend, type ApprovedBy, type SendLog } from './sendLog.ts';

export const OUTBOX_HOLD_MS = 5 * 60_000;

export type OutboxStatus = 'queued' | 'sent' | 'cancelled' | 'stopped-by-pause' | 'stopped-by-do-not-contact';

export interface OutboxItem {
  readonly draft: Draft;
  readonly queuedAt: number;
  readonly sendAt: number;
  readonly approvedBy: ApprovedBy;
  readonly status: OutboxStatus;
  readonly closedAt: number | null;
}

export type Outbox = readonly OutboxItem[];

export function enqueue(outbox: Outbox, draft: Draft, decision: Decision, now: number): Outbox {
  if (decision.outcome !== 'send-after-hold') throw new Error(`Draft ${draft.id} was not cleared to send: ${decision.reason}`);
  if (outbox.some((item) => item.draft.id === draft.id)) throw new Error(`Draft ${draft.id} is already in the outbox`);
  const item: OutboxItem = {
    draft,
    queuedAt: now,
    sendAt: Math.max(decision.sendAt, now + OUTBOX_HOLD_MS),
    approvedBy: decision.approvedBy,
    status: 'queued',
    closedAt: null,
  };
  return [...outbox, item];
}

function close(outbox: Outbox, shouldClose: (item: OutboxItem) => boolean, status: OutboxStatus, now: number): Outbox {
  return outbox.map((item) => (item.status === 'queued' && shouldClose(item) ? { ...item, status, closedAt: now } : item));
}

export function cancel(outbox: Outbox, draftId: string, now: number): Outbox {
  return close(outbox, (item) => item.draft.id === draftId, 'cancelled', now);
}

export function pauseJack(config: ClientConfig, outbox: Outbox, now: number): { config: ClientConfig; outbox: Outbox } {
  return { config: { ...config, paused: true }, outbox: close(outbox, () => true, 'stopped-by-pause', now) };
}

export function releaseDue(
  outbox: Outbox,
  log: SendLog,
  config: ClientConfig,
  now: number,
  optedOut: readonly string[],
): { outbox: Outbox; log: SendLog; sent: OutboxItem[] } {
  if (config.paused) return { outbox: close(outbox, () => true, 'stopped-by-pause', now), log, sent: [] };

  let nextLog = log;
  const sent: OutboxItem[] = [];
  const nextOutbox = outbox.map((item): OutboxItem => {
    if (item.status !== 'queued' || item.sendAt > now) return item;
    // Someone can text STOP during the hold, so the list is checked again at the moment of sending.
    if (onDoNotContact(item.draft.to, config.doNotContact, optedOut).length > 0) {
      return { ...item, status: 'stopped-by-do-not-contact', closedAt: now };
    }
    const sentItem: OutboxItem = { ...item, status: 'sent', closedAt: now };
    nextLog = appendSend(nextLog, { messageId: item.draft.id, to: item.draft.to, sentAt: now, approvedBy: item.approvedBy });
    sent.push(sentItem);
    return sentItem;
  });
  return { outbox: nextOutbox, log: nextLog, sent };
}
