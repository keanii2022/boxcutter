// Google Calendar through its REST API with plain fetch, on the same Google sign-in as Gmail.

const CALENDAR = 'https://www.googleapis.com/calendar/v3';

/** See when the owner is busy (not what the events are), and add holds to calendars they own. */
export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned'];

/** Owners who connected before the calendar was asked for only have the Gmail scopes. */
export const hasCalendarScopes = (granted: string[]) => CALENDAR_SCOPES.every((s) => granted.includes(s));

export interface WorkingHours {
  /** 0 = Sunday. */
  days: number[];
  /** "HH:MM", in the owner's time zone. */
  start: string;
  end: string;
}

export const WORKING_HOURS: WorkingHours = { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' };
export const SLOT_MINUTES = 60;
export const OFFER_COUNT = 3;
/** Nothing sooner than this is offered: the reply still has to be approved, sent and read. */
const LEAD_MS = 12 * 60 * 60_000;
const HORIZON_DAYS = 14;

export interface Span {
  start: number;
  end: number;
}

interface Slot extends Span {
  /** The owner's local date, "YYYY-M-D". */
  day: string;
  /** Minutes after local midnight. */
  minute: number;
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

// ---- Time zones, without a date library ----

function wallClock(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute'), second: part('second') };
}

const offsetAt = (at: number, timeZone: string) => {
  const w = wallClock(at, timeZone);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(at / 1000) * 1000;
};

/** A wall-clock time in a zone as an instant. The offset is taken twice so a DST change that day lands right. */
export function zonedTime(year: number, month: number, day: number, minutes: number, timeZone: string) {
  const asUtc = Date.UTC(year, month - 1, day, 0, minutes);
  return asUtc - offsetAt(asUtc - offsetAt(asUtc, timeZone), timeZone);
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Every slot inside working hours from `from` + the lead time on, busy or not. Same input, same slots. */
function workingSlots(from: number, timeZone: string, hours: WorkingHours, slotMinutes: number): Slot[] {
  const earliest = from + LEAD_MS;
  const first = wallClock(earliest, timeZone);
  const open = toMinutes(hours.start);
  const close = toMinutes(hours.end);
  const slots: Slot[] = [];
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const date = new Date(Date.UTC(first.year, first.month - 1, first.day + i));
    if (!hours.days.includes(date.getUTCDay())) continue;
    const [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
    for (let minute = open; minute + slotMinutes <= close; minute += slotMinutes) {
      const start = zonedTime(y, m, d, minute, timeZone);
      if (start >= earliest) slots.push({ start, end: start + slotMinutes * 60_000, day: `${y}-${m}-${d}`, minute });
    }
  }
  return slots;
}

export interface SlotOptions {
  now: number;
  timeZone: string;
  hours?: WorkingHours;
  slotMinutes?: number;
}

/** Open times to offer: one a day, alternating morning and afternoon, so the customer gets a real choice. */
export function openSlots(opts: SlotOptions & { busy: Span[]; count?: number }): Span[] {
  const hours = opts.hours ?? WORKING_HOURS;
  const free = workingSlots(opts.now, opts.timeZone, hours, opts.slotMinutes ?? SLOT_MINUTES).filter((s) => !opts.busy.some((b) => overlaps(s, b)));
  const byDay = new Map<string, Slot[]>();
  for (const slot of free) byDay.set(slot.day, [...(byDay.get(slot.day) ?? []), slot]);
  const midday = (toMinutes(hours.start) + toMinutes(hours.end)) / 2;
  const picks: Span[] = [];
  for (const day of byDay.values()) {
    if (picks.length >= (opts.count ?? OFFER_COUNT)) break;
    const pick = picks.length % 2 === 1 ? day.find((s) => s.minute >= midday) ?? day[0] : day[0];
    picks.push({ start: pick.start, end: pick.end });
  }
  return picks;
}

/** How a time reads in the reply. Built by hand, not by Intl's full format, so the text is stable to match later. */
export function slotLabel(start: number, timeZone: string, language: 'en' | 'es') {
  const locale = language === 'es' ? 'es' : 'en-US';
  const name = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone, ...opts }).format(start);
  const w = wallClock(start, timeZone);
  const hour = w.hour % 12 || 12;
  const time = `${hour}:${String(w.minute).padStart(2, '0')}`;
  return language === 'es'
    ? `${name({ weekday: 'long' })} ${w.day} de ${name({ month: 'long' })} ${hour === 1 ? 'a la' : 'a las'} ${time} ${w.hour < 12 ? 'a.m.' : 'p.m.'}`
    : `${name({ weekday: 'long' })}, ${name({ month: 'long' })} ${w.day} at ${time} ${w.hour < 12 ? 'AM' : 'PM'}`;
}

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ');

/** The times a reply drafted at `draftedAt` offered and still offers, after any edits the owner made. */
export function offeredIn(body: string, opts: SlotOptions & { draftedAt: number; language: 'en' | 'es' }): Span[] {
  const text = normalize(body);
  return workingSlots(opts.draftedAt, opts.timeZone, opts.hours ?? WORKING_HOURS, opts.slotMinutes ?? SLOT_MINUTES)
    .filter((s) => s.start > opts.now && text.includes(normalize(slotLabel(s.start, opts.timeZone, opts.language))))
    .map((s) => ({ start: s.start, end: s.end }));
}

// ---- The API ----

export interface CalendarApi {
  busy(from: number, to: number, timeZone: string): Promise<Span[]>;
  hold(span: Span, timeZone: string, event: { title: string; note: string }): Promise<void>;
}

export function calendarApi(token: () => Promise<string>, http: typeof fetch = fetch): CalendarApi {
  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await http(`${CALENDAR}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Calendar ${path} failed (${res.status})`);
    return (await res.json()) as T;
  }

  return {
    async busy(from, to, timeZone) {
      const found = await post<{ calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }> }>('/freeBusy', {
        timeMin: new Date(from).toISOString(),
        timeMax: new Date(to).toISOString(),
        timeZone,
        items: [{ id: 'primary' }],
      });
      const primary = found.calendars?.primary;
      // A calendar Google couldn't read comes back with no busy times, which would look wide open.
      if (!primary || primary.errors?.length) throw new Error('Calendar free/busy unreadable');
      return (primary.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
    },
    async hold(span, timeZone, event) {
      await post('/calendars/primary/events', {
        summary: event.title,
        description: event.note,
        start: { dateTime: new Date(span.start).toISOString(), timeZone },
        end: { dateTime: new Date(span.end).toISOString(), timeZone },
        status: 'tentative',
        transparency: 'opaque',
      });
    },
  };
}

/** Real open times on the owner's calendar, written the way the reply should say them. */
export async function offerTimes(api: CalendarApi, opts: SlotOptions & { language: 'en' | 'es' }): Promise<string[]> {
  const hours = opts.hours ?? WORKING_HOURS;
  const all = workingSlots(opts.now, opts.timeZone, hours, opts.slotMinutes ?? SLOT_MINUTES);
  if (!all.length) return [];
  const busy = await api.busy(all[0].start, all[all.length - 1].end, opts.timeZone);
  return openSlots({ ...opts, busy }).map((s) => slotLabel(s.start, opts.timeZone, opts.language));
}

/**
 * Runs once the owner-approved reply has gone out: holds each time it offered that is still free right now.
 * A time someone else took during the outbox hold is skipped, not double-booked.
 */
export async function holdOffered(api: CalendarApi, opts: SlotOptions & { body: string; draftedAt: number; language: 'en' | 'es'; who: string }): Promise<Span[]> {
  const offered = offeredIn(opts.body, opts);
  if (!offered.length) return [];
  const busy = await api.busy(Math.min(...offered.map((s) => s.start)), Math.max(...offered.map((s) => s.end)), opts.timeZone);
  const free = offered.filter((s) => !busy.some((b) => overlaps(s, b)));
  const event = opts.language === 'es'
    ? { title: `Apartado para ${opts.who}`, note: 'Se le ofreció por correo. Aún no confirma: bórralo si no lo toma.' }
    : { title: `Held for ${opts.who}`, note: "Offered by email. Not confirmed yet: delete this if they don't take it." };
  for (const slot of free) await api.hold(slot, opts.timeZone, event);
  return free;
}
