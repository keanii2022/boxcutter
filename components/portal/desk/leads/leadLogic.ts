'use client';

// Everything the Leads screens do to state, in one place, so the list, the call view and the board react the same way.
import { useCallback, useState } from 'react';
import { usePortal, newId, nowIso } from '@/lib/portal/store';
import { LEAD_CAPS, LEAD_KINDS, sampleLeads, type LeadKind } from '@/lib/portal/desk/leads';
import { tradeOf, wordsFor } from '@/lib/portal/trades';
import type { Draft, IconName, Lead, LeadStatus, PortalState } from '@/lib/portal/types';
import { both, localeOf, tr, type Lang } from '@/lib/portal/lang';

const DAY = 86_400_000;

export const STATUS_META: Record<Exclude<LeadStatus, 'new'>, { label: string; es: string; icon: IconName; tone: 'plain' | 'warm' | 'good' | 'stop' }> = {
  called: { label: 'Called', es: 'Llamado', icon: 'phone', tone: 'plain' },
  voicemail: { label: 'Left voicemail', es: 'Dejé mensaje', icon: 'message', tone: 'warm' },
  'no-answer': { label: 'No answer', es: 'No contestó', icon: 'clock', tone: 'plain' },
  'not-interested': { label: 'Not interested', es: 'No le interesa', icon: 'x', tone: 'stop' },
  walkthrough: { label: 'Wants a walkthrough', es: 'Quiere una visita', icon: 'calendar', tone: 'warm' },
  booked: { label: 'Booked', es: 'Reservado', icon: 'check', tone: 'good' },
  won: { label: 'Won', es: 'Ganado', icon: 'star', tone: 'good' },
};

export const statusLabel = (status: Exclude<LeadStatus, 'new'>) => tr(STATUS_META[status].label, STATUS_META[status].es);

/** Picker order: the likely outcomes first, the happy ending last and biggest. */
export const PICKER_ORDER: Exclude<LeadStatus, 'new'>[] = ['called', 'voicemail', 'no-answer', 'not-interested', 'walkthrough', 'booked', 'won'];

const endOfToday = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); };

function startOfWeek() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** "today", "tomorrow", "Thursday" this week, else "Dec 14". Spanish carries its article: "el jueves", "el 14 dic". */
export function dayWord(iso: string, lang?: Lang) {
  const es = (lang ?? (tr('en', 'es') as Lang)) === 'es';
  const locale = localeOf(es ? 'es' : 'en');
  const d = new Date(iso);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY);
  if (days === 0) return es ? 'hoy' : 'today';
  if (days === 1) return es ? 'mañana' : 'tomorrow';
  if (days > 1 && days < 7) return (es ? 'el ' : '') + d.toLocaleDateString(locale, { weekday: 'long' });
  return (es ? 'el ' : '') + d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export const clockWord = (iso: string, lang?: Lang) =>
  new Date(iso).toLocaleTimeString(localeOf(lang), { hour: 'numeric', minute: '2-digit' }).replace(':00', '');

/** "at 2 PM" / "a las 2 p. m." (Spanish says "a la 1"). */
export function atClock(iso: string, lang?: Lang) {
  const es = (lang ?? (tr('en', 'es') as Lang)) === 'es';
  const clock = clockWord(iso, es ? 'es' : 'en');
  if (!es) return `at ${clock}`;
  return `${new Date(iso).getHours() % 12 === 1 ? 'a la' : 'a las'} ${clock}`;
}

export const openingLine = (lead: Lead) => lead.callScript.split('\n\n')[0];
/** "Rosa" for a greeting; doctors get "Dr. Nair". */
export function firstName(lead: Lead) {
  const words = lead.name.split(' ');
  return words[0] === 'Dr.' ? `Dr. ${words[words.length - 1]}` : words[0];
}

export const isDue = (lead: Lead) =>
  !!lead.callBackOn && ['voicemail', 'no-answer', 'called'].includes(lead.status) && new Date(lead.callBackOn).getTime() <= endOfToday();

/** Leads Jack has handed over: released, and not someone who's already a customer. */
export function visibleLeads(state: PortalState) {
  const now = Date.now();
  const customers = new Set(state.desk.customers.filter((c) => c.kept !== false).map((c) => c.name.trim().toLowerCase()));
  return state.desk.leads.filter(
    (l) => new Date(l.releasedAt).getTime() <= now && !customers.has(l.name.toLowerCase()) && !customers.has(l.business.toLowerCase()),
  );
}

/** Not-yet-released leads that match the owner's answers, nearest first: their own, then their trade's samples. */
export function findPool(state: PortalState, kind: LeadKind | 'any', radius: number, count: number) {
  const now = Date.now();
  const customers = new Set(state.desk.customers.filter((c) => c.kept !== false).map((c) => c.name.trim().toLowerCase()));
  const known = new Set(state.desk.leads.map((l) => l.id));
  const unreleased = state.desk.leads.filter((l) => new Date(l.releasedAt).getTime() > now);
  const samples = sampleLeads(tradeOf(state.user), state.user).filter((l) => !known.has(l.id));
  return [...unreleased, ...samples]
    .filter((l) => kind === 'any' || LEAD_KINDS[l.id] === kind)
    .filter((l) => l.distanceMi <= radius && !customers.has(l.name.toLowerCase()) && !customers.has(l.business.toLowerCase()))
    .sort((a, b) => a.distanceMi - b.distanceMi)
    .slice(0, count);
}

export function capInfo(state: PortalState) {
  const plan = state.plan?.id ?? 'jack';
  const cap = LEAD_CAPS[plan];
  const weekStart = startOfWeek();
  const now = Date.now();
  const handed = state.desk.leads.filter((l) => { const t = new Date(l.releasedAt).getTime(); return t >= weekStart && t <= now; }).length;
  return { plan, week: cap.week, perMorning: cap.perMorning, left: Math.max(0, cap.week - handed) };
}

/** Three walkthrough times, two to three weekdays out. The first is Jack's pick. */
export function walkthroughSlots() {
  const slots: string[] = [];
  const d = new Date();
  d.setDate(d.getDate() + 2);
  while (slots.length < 3) {
    if (d.getDay() !== 0 && d.getDay() !== 6) {
      for (const hour of [10, 14]) if (slots.length < 3) slots.push(new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour).toISOString());
    }
    d.setDate(d.getDate() + 1);
  }
  return slots;
}

/** What one status tap did, so the screen can react and offer Undo. */
export interface StatusResult { before: Lead; line: string }

export function useLeadActions() {
  const { state, update, logActivity } = usePortal();
  const owner = state.user?.firstName ?? 'Sam';
  const business = state.user?.business ?? 'Bright Paws Mobile Grooming';
  const { pitchSubject, walkthrough } = wordsFor(state.user);

  const patchLead = useCallback(
    (id: string, patch: Partial<Lead>) =>
      update((s) => ({ ...s, desk: { ...s.desk, leads: s.desk.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)) } })),
    [update],
  );

  const addDraft = useCallback(
    (draft: Omit<Draft, 'id' | 'createdAt' | 'status' | 'channel' | 'kind'>) => {
      const id = newId();
      update((s) => ({ ...s, drafts: [{ id, kind: 'email', channel: 'gmail', createdAt: nowIso(), status: 'waiting', ...draft }, ...s.drafts] }));
      return id;
    },
    [update],
  );

  const removeDraft = useCallback((id: string) => update((s) => ({ ...s, drafts: s.drafts.filter((d) => d.id !== id) })), [update]);

  const setStatus = useCallback(
    (lead: Lead, status: Exclude<LeadStatus, 'walkthrough'>): StatusResult => {
      const at = nowIso();
      let callBackOn: string | undefined;
      let line: string;
      const who = firstName(lead);
      if (status === 'voicemail') {
        callBackOn = new Date(Date.now() + 2 * DAY).toISOString();
        line = tr(`Call back ${dayWord(callBackOn)}`, `Llamar de nuevo ${dayWord(callBackOn)}`);
      } else if (status === 'no-answer') {
        callBackOn = new Date(Date.now() + DAY).toISOString();
        line = tr('Try again tomorrow', 'Intenta otra vez mañana');
      } else if (status === 'not-interested') line = tr(`${who} is off your list`, `${who} ya no está en tu lista`);
      else if (status === 'won') line = tr(`${who} is a win`, `${who} es un cliente ganado`);
      else if (status === 'booked') line = tr(`${who} is booked`, `${who} ya reservó`);
      else if (status === 'new') line = tr(`${who} is back to new`, `${who} vuelve a nuevo`);
      else line = tr(`Called ${who}`, `Llamaste a ${who}`);
      patchLead(lead.id, { status, statusAt: at, callBackOn });
      if (status !== 'new') {
        const meta = STATUS_META[status];
        logActivity(status === 'won' || status === 'booked' ? 'booked' : 'system', both(`${meta.label}: ${lead.name}, ${lead.business}.`, `${meta.es}: ${lead.name}, ${lead.business}.`));
      }
      return { before: lead, line };
    },
    [patchLead, logActivity],
  );

  const bookWalkthrough = useCallback(
    (lead: Lead, when: string) => {
      const day = (lang: Lang) => `${dayWord(when, lang)} ${atClock(when, lang)}`;
      const draftId = addDraft({
        to: `${lead.name}, ${lead.business}`,
        subject: tr(`Walkthrough ${day('en')}`, `Visita ${day('es')}`),
        body: tr(
          `Hi ${firstName(lead)},\n\nThanks for the chat today. Just confirming I'll come by ${day('en')} to walk you through ${walkthrough}. It takes about 20 minutes.\n\nIf another time is better, just reply here.\n\n${owner}\n${business}`,
          `Hola ${firstName(lead)}:\n\nGracias por la plática de hoy. Te confirmo que paso ${day('es')} para mostrarte ${walkthrough}. Toma unos 20 minutos.\n\nSi te queda mejor otro horario, respóndeme aquí.\n\n${owner}\n${business}`,
        ),
        why: tr(`${lead.name} asked for a walkthrough on the phone. This confirms the time.`, `${lead.name} pidió una visita por teléfono. Este correo confirma la hora.`),
      });
      patchLead(lead.id, { status: 'walkthrough', statusAt: nowIso(), callBackOn: when });
      logActivity('drafted', both(
        `Walkthrough with ${lead.name} (${lead.business}) ${day('en')}. Confirm email drafted.`,
        `Visita con ${lead.name} (${lead.business}) ${day('es')}. Correo de confirmación en borrador.`,
      ));
      return { before: lead, draftId };
    },
    [addDraft, patchLead, logActivity, owner, business, walkthrough],
  );

  const draftEmail = useCallback(
    (lead: Lead) => {
      addDraft({
        to: `${lead.name}, ${lead.business}`,
        subject: tr(`${pitchSubject} for ${lead.business}`, `${pitchSubject} para ${lead.business}`),
        body: tr(
          `Hi ${firstName(lead)},\n\nI'm ${owner}, I run ${business} here in the city. ${lead.emailLine}\n\nWould you be open to a quick call this week?\n\n${owner}`,
          `Hola ${firstName(lead)}:\n\nSoy ${owner}, tengo ${business} aquí en la ciudad. ${lead.emailLine}\n\n¿Te animas a una llamada rápida esta semana?\n\n${owner}`,
        ),
        why: tr(
          `First note to a lead I found: ${lead.why.charAt(0).toLowerCase()}${lead.why.slice(1)}`,
          `Primer mensaje a un cliente nuevo que encontré: ${lead.why.charAt(0).toLowerCase()}${lead.why.slice(1)}`,
        ),
        cold: true,
      });
      logActivity('drafted', both(`Drafted a first email to ${lead.name} at ${lead.business}.`, `Primer correo en borrador para ${lead.name} de ${lead.business}.`));
    },
    [addDraft, logActivity, owner, business, pitchSubject],
  );

  /** Undo: put the lead back exactly as it was, and take back any draft the tap made. */
  const restore = useCallback(
    (before: Lead, draftId?: string) => {
      update((s) => ({ ...s, desk: { ...s.desk, leads: s.desk.leads.map((l) => (l.id === before.id ? before : l)) } }));
      if (draftId) removeDraft(draftId);
    },
    [update, removeDraft],
  );

  /** Hands a lead over now. Trade samples aren't in the list yet, so they're added. */
  const release = useCallback(
    (lead: Lead) =>
      update((s) => {
        const released = { ...lead, releasedAt: nowIso() };
        const leads = s.desk.leads.some((l) => l.id === lead.id)
          ? s.desk.leads.map((l) => (l.id === lead.id ? { ...l, releasedAt: released.releasedAt } : l))
          : [...s.desk.leads, released];
        return { ...s, desk: { ...s.desk, leads } };
      }),
    [update],
  );
  const setNote = useCallback((lead: Lead, note: string) => patchLead(lead.id, { note: note.trim() || undefined }), [patchLead]);

  return { setStatus, bookWalkthrough, draftEmail, restore, release, setNote, logActivity };
}

const HINT_KEY = 'bc-leads-hints';
const HINT_QUIET_MS = 30 * DAY;

function readHints(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(HINT_KEY) ?? '{}'); } catch { return {}; }
}

const isQuiet = (id: string) => Date.now() - (readHints()[id] ?? 0) <= HINT_QUIET_MS;

/** Jacques hints: only on the Jack plan, and each one stays quiet for 30 days after it's dismissed. */
export function useHint(id: string) {
  const { state } = usePortal();
  const [quiet, setQuiet] = useState(() => isQuiet(id));
  const show = (state.plan?.id ?? 'jack') === 'jack' && !quiet;
  const dismiss = () => {
    try { localStorage.setItem(HINT_KEY, JSON.stringify({ ...readHints(), [id]: Date.now() })); } catch {}
    setQuiet(true);
  };
  return { show, dismiss };
}
