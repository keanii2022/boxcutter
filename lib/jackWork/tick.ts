import { onDoNotContact } from '../agent/contacts.ts';
import { isPlainAddress } from './address.ts';
import { runCheckIn, type CheckInDeps } from './checkIn.ts';
import { DRAFT_MONTH_CAP_USD, monthStart } from './config.ts';
import type { Channel, Drafter, Inbound, JackChannel, JackItem, JackStore, Owner, SlotHold } from './types.ts';

export interface TickResult {
  drafted: number;
  sent: number;
  stopped: number;
  checkIns: number;
  errors: string[];
}

export interface TickDeps {
  store: JackStore;
  channels: Partial<Record<JackChannel, Channel>>;
  drafter: Drafter;
  now: number;
  /** Per owner per month, in dollars. */
  monthCapUsd?: number;
  /** Left out where there's no real owner or mail service, e.g. local dev. */
  checkIn?: CheckInDeps;
}

const say = (owner: Owner, en: string, es: string) => (owner.config.language === 'es' ? es : en);

// Same id for the same message every time, so a tick that dies halfway can't make a second card.
export const itemIdFor = (ownerId: string, message: Inbound) => `${ownerId}:${message.channel}:${message.id}`;

async function draftNew(deps: TickDeps, owner: Owner, channel: Channel, result: TickResult) {
  const { store, drafter, now } = deps;
  const cap = deps.monthCapUsd ?? DRAFT_MONTH_CAP_USD;
  const seen = (id: string) => store.wasSeen(owner.ownerId, channel.id, id);
  for (const message of await channel.fetchNew(owner, seen)) {
    if (await seen(message.id)) continue;
    if (message.kind === 'other') {
      await store.markSeen(owner.ownerId, channel.id, message.id);
      continue;
    }

    let body = '';
    let why = message.kind === 'lead'
      ? say(owner, `New lead: ${message.fromName} wrote in for the first time. Here's a reply.`, `Cliente nuevo: ${message.fromName} escribió por primera vez. Aquí va una respuesta.`)
      : message.kind === 'customer'
        ? say(owner, `${message.fromName} wrote in. You've emailed them before. Here's a reply.`, `${message.fromName} escribió. Ya le has escrito antes. Aquí va una respuesta.`)
        : say(owner, `${message.fromName} wrote in. Here's a reply.`, `${message.fromName} escribió. Aquí va una respuesta.`);
    if ((await store.spentSince(owner.ownerId, monthStart(now))) >= cap) {
      why = say(owner, `${message.fromName} wrote in. I'm out of writing time this month, so this one's yours to write.`, `${message.fromName} escribió. Este mes ya no me queda tiempo para escribir, así que esta te toca a ti.`);
    } else {
      try {
        const draft = await drafter.draft({ businessName: owner.config.businessName, language: owner.config.language, message });
        body = draft.body;
        await store.addSpend(owner.ownerId, draft.usd, now);
        if (!body) why = say(owner, `${message.fromName} wrote in. This one's yours to write: tap Edit.`, `${message.fromName} escribió. Esta te toca escribirla a ti: toca Editar.`);
      } catch (error) {
        // Left unseen on purpose: the next tick tries this message again.
        result.errors.push(`draft ${owner.ownerId}/${message.id}: ${(error as Error).message}`);
        continue;
      }
    }

    const item: JackItem = {
      id: itemIdFor(owner.ownerId, message),
      ownerId: owner.ownerId,
      channel: channel.id,
      status: 'waiting',
      to: message.from,
      toName: message.fromName || message.from,
      subject: message.subject ? (/^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`) : '',
      body,
      why,
      replyTo: message.id,
      createdAt: now,
      updatedAt: now,
      sendAt: null,
      approvedBy: null,
      sentAt: null,
      note: null,
      ...(message.kind ? { kind: message.kind } : {}),
      ...(message.openSlots?.length ? { offered: message.openSlots } : {}),
    };
    // Create-only: an overlapping tick may have drafted this while the model was writing, and the owner may
    // already have approved or sent it. Overwriting would put it back in Needs you to be sent again.
    if (await store.createItem(item)) result.drafted++;
    await store.markSeen(owner.ownerId, channel.id, message.id);
  }
}

/** How long an item may sit in `sending` before Jack admits he can't tell whether it went out. */
export const SENDING_STUCK_MS = 15 * 60_000;

// Stuck in `sending` means a run died around the send. Gmail may already have it, so it is never resent:
// the owner is told to check instead.
async function flagStuckSends(deps: TickDeps, owner: Owner, items: JackItem[], result: TickResult) {
  const { store, now } = deps;
  for (const item of items) {
    if (item.status !== 'sending' || Math.max(item.sendAt ?? 0, item.updatedAt) + SENDING_STUCK_MS > now) continue;
    try {
      if (!(await store.claimItem(owner.ownerId, item.id, 'sending', 'blocked'))) continue;
      await store.saveItem({
        ...item,
        status: 'blocked',
        note: say(owner, "Check your Sent folder: I'm not sure this went out.", 'Revisa tu carpeta de Enviados: no estoy seguro de que haya salido.'),
        updatedAt: now,
      });
      result.stopped++;
    } catch (error) {
      result.errors.push(`stuck ${owner.ownerId}/${item.id}: ${(error as Error).message}`);
    }
  }
}

async function sendOne(deps: TickDeps, owner: Owner, channel: Channel, item: JackItem, result: TickResult) {
  const { store, now } = deps;
  if (!(await store.claimItem(owner.ownerId, item.id, 'queued', 'sending'))) return;

  // Someone can ask to stop during the hold, so the list is checked again right before sending.
  if (onDoNotContact([item.to], owner.config.doNotContact, []).length > 0) {
    await store.saveItem({ ...item, status: 'blocked', note: say(owner, 'They asked not to be contacted, so I stopped it.', 'Pidieron que no les escribieran, así que lo detuve.'), updatedAt: now });
    result.stopped++;
    return;
  }
  if (!isPlainAddress(item.to)) {
    await store.saveItem({ ...item, status: 'blocked', note: say(owner, "That isn't one email address, so I stopped it.", 'Eso no es una sola dirección de correo, así que lo detuve.'), updatedAt: now });
    result.stopped++;
    return;
  }
  let holds: SlotHold[] = [];
  try {
    holds = (await channel.send(owner, item))?.holds ?? [];
  } catch (error) {
    await store.saveItem({ ...item, status: 'queued', updatedAt: now });
    result.errors.push(`send ${owner.ownerId}/${item.id}: ${(error as Error).message}`);
    return;
  }
  // The mail is out. If these saves fail the item stays in `sending`, and flagStuckSends tells the owner later.
  await store.saveItem({ ...item, status: 'sent', sentAt: now, updatedAt: now, ...(holds.length ? { holds } : {}) });
  result.sent++;
  await store.logSend(owner.ownerId, { messageId: item.id, to: [item.to], sentAt: now, approvedBy: item.approvedBy ?? { by: 'owner' } });
}

async function sendDue(deps: TickDeps, owner: Owner, result: TickResult) {
  const items = await deps.store.items(owner.ownerId);
  await flagStuckSends(deps, owner, items, result);
  // A paused Jack holds the outbox; approved mail goes out after the owner resumes.
  if (owner.config.paused) return;
  const due = items.filter((i) => i.status === 'queued' && (i.sendAt ?? Infinity) <= deps.now);
  for (const item of due) {
    const channel = deps.channels[item.channel];
    if (!channel || !owner.live.includes(item.channel)) continue;
    try {
      await sendOne(deps, owner, channel, item, result);
    } catch (error) {
      result.errors.push(`send ${owner.ownerId}/${item.id}: ${(error as Error).message}`);
    }
  }
}

/** One pass of Jack's work for every owner with a live account: read new mail, draft replies, send what's due, morning check-in. */
export async function runTick(deps: TickDeps): Promise<TickResult> {
  const result: TickResult = { drafted: 0, sent: 0, stopped: 0, checkIns: 0, errors: [] };
  for (const owner of await deps.store.owners()) {
    for (const id of owner.live) {
      const channel = deps.channels[id];
      if (!channel) continue;
      try {
        await draftNew(deps, owner, channel, result);
      } catch (error) {
        result.errors.push(`read ${owner.ownerId}/${id}: ${(error as Error).message}`);
      }
    }
    try {
      await sendDue(deps, owner, result);
    } catch (error) {
      result.errors.push(`outbox ${owner.ownerId}: ${(error as Error).message}`);
    }
    if (!deps.checkIn) continue;
    try {
      if ((await runCheckIn(deps.store, deps.checkIn, owner, deps.now)) === 'sent') result.checkIns++;
    } catch (error) {
      result.errors.push(`check-in ${owner.ownerId}: ${(error as Error).message}`);
    }
  }
  return result;
}
