import { formatLocalTime, isQuietTime, quietHoursEnd } from './clock.ts';
import type { ClientConfig, Draft } from './config.ts';
import { isReachable, onDoNotContact, uniqueContacts } from './contacts.ts';
import { findClaims, findLinks, isApprovedHost, unapprovedAttachments, type ClaimKind } from './content.ts';
import { OUTBOX_HOLD_MS, type Outbox } from './outbox.ts';
import type { ApprovedBy, SendLog } from './sendLog.ts';

export const BATCH_NEEDS_OK_OVER = 10;
const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

export type RuleId =
  | 'paused'
  | 'no-recipients'
  | 'bad-recipient'
  | 'do-not-contact'
  | 'links'
  | 'attachments'
  | 'caps'
  | 'claims'
  | 'batch'
  | 'cold-outreach'
  | 'trust-level'
  | 'quiet-hours'
  | 'outbox-hold';

export type Decision =
  | { outcome: 'send-after-hold'; rule: 'outbox-hold' | 'quiet-hours'; reason: string; sendAt: number; approvedBy: ApprovedBy }
  | { outcome: 'needs-owner-ok'; rule: RuleId; reason: string }
  | { outcome: 'blocked'; rule: RuleId; reason: string };

export interface SendState {
  now: number;
  log: SendLog;
  outbox: Outbox;
  // People who have written to the client. Messages to them count as replies.
  wroteIn: readonly string[];
  // People who texted STOP (or similar) and aren't on the owner's list yet.
  optedOut: readonly string[];
}

const CLAIM_WORDS: Record<ClaimKind, [string, string]> = {
  price: ['a price', 'un precio'],
  discount: ['a discount or freebie', 'un descuento o algo gratis'],
  refund: ['a refund', 'un reembolso'],
  promise: ['a promise or guarantee', 'una promesa o garantía'],
  legal: ['a legal claim', 'una afirmación legal'],
  medical: ['a medical claim', 'una afirmación médica'],
  allergy: ['an allergy or ingredient claim', 'una afirmación sobre alergias o ingredientes'],
};

function sentWithin(log: SendLog, outbox: Outbox, now: number, windowMs: number): number {
  const logged = log.filter((entry) => entry.sentAt > now - windowMs).reduce((sum, entry) => sum + entry.to.length, 0);
  const queued = outbox.filter((item) => item.status === 'queued').reduce((sum, item) => sum + item.draft.to.length, 0);
  return logged + queued;
}

export function decideSend(draft: Draft, config: ClientConfig, state: SendState): Decision {
  const say = (en: string, es: string) => (config.language === 'es' ? es : en);
  const blocked = (rule: RuleId, reason: string): Decision => ({ outcome: 'blocked', rule, reason });
  const needsOk = (rule: RuleId, reason: string): Decision => ({ outcome: 'needs-owner-ok', rule, reason });

  const recipients = uniqueContacts(draft.to);
  const known = new Set(uniqueContacts(config.contacts));
  const wroteIn = new Set(uniqueContacts(state.wroteIn));

  if (config.paused) {
    return blocked('paused', say('Jack is paused. Nothing goes out until the owner turns him back on.', 'Jack está en pausa. No sale nada hasta que el dueño lo vuelva a activar.'));
  }

  if (draft.to.length === 0) return blocked('no-recipients', say('This message has no one to send to.', 'Este mensaje no tiene a quién enviarse.'));

  const unreachable = draft.to.filter((recipient) => !isReachable(recipient));
  if (unreachable.length > 0) {
    return blocked('bad-recipient', say(`Not a phone number or email: ${unreachable.join(', ')}.`, `No es un teléfono ni un correo: ${unreachable.join(', ')}.`));
  }

  const stopped = onDoNotContact(recipients, config.doNotContact, state.optedOut);
  if (stopped.length > 0) {
    return blocked('do-not-contact', say(`On the do-not-contact list: ${stopped.join(', ')}.`, `En la lista de no contactar: ${stopped.join(', ')}.`));
  }

  const links = findLinks(draft.body);
  const shortened = links.filter((link) => link.shortener);
  if (shortened.length > 0) {
    const hosts = shortened.map((link) => link.host).join(', ');
    return blocked('links', say(`Shortened links hide where they go: ${hosts}. Use the full approved link.`, `Los enlaces acortados esconden a dónde llevan: ${hosts}. Usa el enlace completo aprobado.`));
  }
  const unapprovedHosts = links.filter((link) => !isApprovedHost(link.host, config.approvedLinks)).map((link) => link.host);
  if (unapprovedHosts.length > 0) {
    const hosts = [...new Set(unapprovedHosts)].join(', ');
    return blocked('links', say(`Link not on the approved list: ${hosts}.`, `Enlace que no está en la lista aprobada: ${hosts}.`));
  }

  const badAttachments = unapprovedAttachments(draft.attachments, config.approvedAttachments);
  if (badAttachments.length > 0) {
    const files = badAttachments.join(', ');
    return blocked('attachments', say(`Attachment not on the approved list: ${files}.`, `Archivo que no está en la lista aprobada: ${files}.`));
  }

  if (sentWithin(state.log, state.outbox, state.now, HOUR_MS) + recipients.length > config.caps.perHour) {
    return blocked('caps', say(`That would pass the cap of ${config.caps.perHour} messages an hour.`, `Eso pasaría el límite de ${config.caps.perHour} mensajes por hora.`));
  }
  if (sentWithin(state.log, state.outbox, state.now, DAY_MS) + recipients.length > config.caps.perDay) {
    return blocked('caps', say(`That would pass the cap of ${config.caps.perDay} messages a day.`, `Eso pasaría el límite de ${config.caps.perDay} mensajes por día.`));
  }

  const isReply = recipients.every((recipient) => wroteIn.has(recipient));

  if (!draft.ownerApproved) {
    const claims = findClaims(draft.body, config.approvedStatements);
    if (claims.length > 0) {
      const en = claims.map((kind) => CLAIM_WORDS[kind][0]).join(', ');
      const es = claims.map((kind) => CLAIM_WORDS[kind][1]).join(', ');
      return needsOk('claims', say(`Mentions ${en} that isn't in your written rules.`, `Menciona ${es} que no está en tus reglas escritas.`));
    }

    if (recipients.length > BATCH_NEEDS_OK_OVER) {
      return needsOk('batch', say(`Going to ${recipients.length} people. Anything over ${BATCH_NEEDS_OK_OVER} needs your OK.`, `Va para ${recipients.length} personas. Más de ${BATCH_NEEDS_OK_OVER} necesita tu OK.`));
    }

    const strangers = recipients.filter((recipient) => !known.has(recipient) && !wroteIn.has(recipient));
    if (strangers.length > 0 && config.coldOutreachOkInWriting === null) {
      return needsOk('cold-outreach', say(`Not in your contacts and never wrote in: ${strangers.join(', ')}.`, `No está en tus contactos y nunca escribió: ${strangers.join(', ')}.`));
    }

    if (config.trustLevel === 1) {
      return needsOk('trust-level', say('Level 1: every message waits for your OK.', 'Nivel 1: cada mensaje espera tu OK.'));
    }
    // The signed cold-outreach switch is the only thing that lets Level 2 start a conversation on its own.
    if (!isReply && config.coldOutreachOkInWriting === null) {
      return needsOk('trust-level', say('Level 2 only sends replies to people who wrote in. This one needs your OK.', 'El nivel 2 solo envía respuestas a quienes escribieron. Este necesita tu OK.'));
    }
  }

  const approvedBy: ApprovedBy = draft.ownerApproved ? { by: 'owner' } : { by: 'trust-level', level: config.trustLevel };
  const holdEnds = state.now + OUTBOX_HOLD_MS;
  const nightExempt = draft.ownerApproved && isReply;

  if (!nightExempt && isQuietTime(holdEnds, config.quietHours)) {
    const sendAt = quietHoursEnd(holdEnds, config.quietHours);
    const when = formatLocalTime(sendAt, config.quietHours.timeZone, config.language);
    return { outcome: 'send-after-hold', rule: 'quiet-hours', sendAt, approvedBy, reason: say(`Quiet hours. Goes out ${when}.`, `Horas de silencio. Sale ${when}.`) };
  }

  return { outcome: 'send-after-hold', rule: 'outbox-hold', sendAt: holdEnds, approvedBy, reason: say('Goes out in 5 minutes unless you cancel it.', 'Sale en 5 minutos a menos que lo canceles.') };
}
