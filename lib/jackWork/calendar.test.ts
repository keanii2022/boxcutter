import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarApi, hasCalendarScopes, CALENDAR_SCOPES, holdOffered, offerTimes, offeredIn, openSlots, slotLabel, zonedTime, type Span } from './calendar.ts';

const LA = 'America/Los_Angeles';
// Tuesday 10:00 in Los Angeles.
const T0 = Date.parse('2026-12-15T10:00:00-08:00');
const at = (iso: string) => Date.parse(iso);

function fakeCalendar(busy: { start: string; end: string }[] = []) {
  const calls: { url: string; body: Record<string, unknown>; auth: string }[] = [];
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: JSON.parse(String(init?.body)), auth: (init?.headers as Record<string, string>).Authorization });
    const payload = url.endsWith('/freeBusy') ? { calendars: { primary: { busy } } } : { id: 'event-1' };
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { api: calendarApi(async () => 'access-1', http), calls };
}

describe('open times', () => {
  test('wall-clock times land right on both sides of a DST change', () => {
    assert.equal(zonedTime(2026, 12, 16, 9 * 60, LA), at('2026-12-16T17:00:00Z'));
    assert.equal(zonedTime(2027, 3, 15, 9 * 60, LA), at('2027-03-15T16:00:00Z'));
    assert.equal(zonedTime(2026, 12, 16, 9 * 60, 'Europe/Madrid'), at('2026-12-16T08:00:00Z'));
  });

  test('one time a day inside working hours, never sooner than half a day out, skipping busy ones', () => {
    const busy: Span[] = [{ start: at('2026-12-16T17:00:00Z'), end: at('2026-12-16T18:00:00Z') }];
    const slots = openSlots({ now: T0, timeZone: LA, busy });
    assert.deepEqual(slots.map((s) => slotLabel(s.start, LA, 'en')), [
      'Wednesday, December 16 at 10:00 AM',
      'Thursday, December 17 at 1:00 PM',
      'Friday, December 18 at 9:00 AM',
    ]);
    assert.equal(slots[0].end - slots[0].start, 60 * 60_000);
  });

  test('weekends are skipped and a fully booked day is passed over', () => {
    const friday = Date.parse('2026-12-18T10:00:00-08:00');
    const mondayAllDay: Span[] = [{ start: at('2026-12-21T17:00:00Z'), end: at('2026-12-22T01:00:00Z') }];
    const slots = openSlots({ now: friday, timeZone: LA, busy: mondayAllDay, count: 2 });
    assert.deepEqual(slots.map((s) => slotLabel(s.start, LA, 'en')), ['Tuesday, December 22 at 9:00 AM', 'Wednesday, December 23 at 1:00 PM']);
  });

  test('Spanish labels read naturally', () => {
    assert.equal(slotLabel(at('2026-12-16T17:00:00Z'), LA, 'es'), 'miércoles 16 de diciembre a las 9:00 a.m.');
    assert.equal(slotLabel(at('2026-12-17T21:00:00Z'), LA, 'es'), 'jueves 17 de diciembre a la 1:00 p.m.');
  });

  test('the times a reply offers are found again, after edits, and only while still ahead', () => {
    const body = 'Hi Ana! We could do  wednesday, December 16 at 9:00 AM, or Friday, December 18 at 9:00 AM.';
    const found = offeredIn(body, { now: T0 + 60_000, draftedAt: T0, timeZone: LA, language: 'en' });
    assert.deepEqual(found.map((s) => s.start), [at('2026-12-16T17:00:00Z'), at('2026-12-18T17:00:00Z')]);
    assert.deepEqual(offeredIn(body, { now: at('2026-12-17T00:00:00Z'), draftedAt: T0, timeZone: LA, language: 'en' }).map((s) => s.start), [at('2026-12-18T17:00:00Z')]);
    assert.deepEqual(offeredIn('Come by any time this week.', { now: T0, draftedAt: T0, timeZone: LA, language: 'en' }), []);
  });

  test('the scope check wants both calendar scopes', () => {
    assert.equal(hasCalendarScopes(CALENDAR_SCOPES), true);
    assert.equal(hasCalendarScopes([CALENDAR_SCOPES[0]]), false);
  });
});

describe('Calendar API', () => {
  test('open times come from the owner\'s free/busy, asked in their time zone', async () => {
    const { api, calls } = fakeCalendar([{ start: '2026-12-16T17:00:00Z', end: '2026-12-16T18:00:00Z' }]);
    const times = await offerTimes(api, { now: T0, timeZone: LA, language: 'en' });
    assert.equal(times[0], 'Wednesday, December 16 at 10:00 AM');
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/calendar\/v3\/freeBusy$/);
    assert.deepEqual(calls[0].body.items, [{ id: 'primary' }]);
    assert.equal(calls[0].body.timeZone, LA);
    assert.equal(calls[0].auth, 'Bearer access-1');
  });

  test('holding re-checks: a time taken since the draft is skipped, a free one gets a tentative hold', async () => {
    const { api, calls } = fakeCalendar([{ start: '2026-12-16T17:30:00Z', end: '2026-12-16T18:00:00Z' }]);
    const body = 'Wednesday, December 16 at 9:00 AM or Thursday, December 17 at 1:00 PM?';
    const spanish = await holdOffered(api, { body, draftedAt: T0, now: T0 + 6 * 60_000, timeZone: LA, language: 'es', who: 'Ana Rider' });
    assert.deepEqual(spanish, [], 'Spanish labels were never in this English body');
    assert.equal(calls.length, 0);

    const english = await holdOffered(api, { body, draftedAt: T0, now: T0 + 6 * 60_000, timeZone: LA, language: 'en', who: 'Ana Rider' });
    assert.deepEqual(english.map((s) => s.start), [at('2026-12-17T21:00:00Z')]);
    const event = calls.find((c) => c.url.endsWith('/calendars/primary/events'))!.body as { summary: string; status: string; transparency: string; start: { dateTime: string; timeZone: string } };
    assert.equal(event.summary, 'Held for Ana Rider');
    assert.equal(event.status, 'tentative');
    assert.equal(event.transparency, 'opaque');
    assert.deepEqual(event.start, { dateTime: '2026-12-17T21:00:00.000Z', timeZone: LA });
  });

  test('an unreadable calendar is an error, not a wide-open week', async () => {
    const http = (async () => new Response(JSON.stringify({ calendars: { primary: { errors: [{ reason: 'notFound' }] } } }), { status: 200 })) as typeof fetch;
    await assert.rejects(offerTimes(calendarApi(async () => 'a', http), { now: T0, timeZone: LA, language: 'en' }), /unreadable/);
  });
});
