import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarApi, candidateSlots, hasCalendarScopes, CALENDAR_SCOPES, holdOffered, offerTimes, openSlots, slotLabel, stillOffered, toOffered, zonedTime, type Span } from './calendar.ts';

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

  describe('finding offered times again in the sent reply', () => {
    const slot = (iso: string) => toOffered({ start: at(iso), end: at(iso) + 60 * 60_000 }, LA);
    const WED_9 = slot('2026-12-16T17:00:00Z');
    const THU_1 = slot('2026-12-17T21:00:00Z');
    const FRI_9 = slot('2026-12-18T17:00:00Z');
    const offered = [WED_9, THU_1, FRI_9];
    const found = (body: string, slots = offered) => stillOffered(body, slots).map((s) => s.labels.en);

    test('each slot carries both wordings', () => {
      assert.deepEqual(WED_9.labels, { en: 'Wednesday, December 16 at 9:00 AM', es: 'miércoles 16 de diciembre a las 9:00 a.m.' });
    });

    test('exact wording, either language', () => {
      assert.deepEqual(found('Hi Ana! We could do  wednesday, December 16 at 9:00 AM. Which works?'), [WED_9.labels.en]);
      assert.deepEqual(found('¡Hola Ana! Podemos el miércoles 16 de diciembre a las 9:00 a.m. o el jueves 17 de diciembre a la 1:00 p.m.'), [WED_9.labels.en, THU_1.labels.en]);
    });

    test('small rewording still counts: "9 AM", "9am", no weekday, no accents, weekday only when it can only mean one day', () => {
      assert.deepEqual(found('How about December 16 at 9 AM, or Thursday at 1pm?'), [WED_9.labels.en, THU_1.labels.en]);
      assert.deepEqual(found('Puede ser el miercoles 16 de diciembre a las 9 a. m.'), [WED_9.labels.en]);
      assert.deepEqual(found('Friday, Dec. 18 works, at 9:00 AM.'), [], 'the date and time have to stay together');
      const twoWednesdays = [WED_9, slot('2026-12-23T17:00:00Z')];
      assert.deepEqual(found('Wednesday at 9 AM?', twoWednesdays), [], 'two Wednesdays: the weekday alone is ambiguous');
    });

    test('a time the owner deleted is not found, and nothing is found in a reply with no times', () => {
      assert.deepEqual(found('We could do Friday, December 18 at 9:00 AM.'), [FRI_9.labels.en]);
      assert.deepEqual(found('Come by any time this week.'), []);
      assert.deepEqual(found('December 1 at 9 AM'), [], 'a day number is never matched inside another');
    });

    test('old items without kept times are matched against every slot the draft could have offered', () => {
      const candidates = candidateSlots(T0, LA);
      assert.deepEqual(stillOffered('Thursday, December 17 at 1:00 PM?', candidates).map((s) => s.start), [THU_1.start]);
    });
  });

  test('the scope check wants both calendar scopes', () => {
    assert.equal(hasCalendarScopes(CALENDAR_SCOPES), true);
    assert.equal(hasCalendarScopes([CALENDAR_SCOPES[0]]), false);
  });
});

describe('Calendar API', () => {
  test('open times come from the owner\'s free/busy, asked in their time zone', async () => {
    const { api, calls } = fakeCalendar([{ start: '2026-12-16T17:00:00Z', end: '2026-12-16T18:00:00Z' }]);
    const slots = await offerTimes(api, { now: T0, timeZone: LA });
    assert.deepEqual(slots[0], {
      start: at('2026-12-16T18:00:00Z'), end: at('2026-12-16T19:00:00Z'),
      labels: { en: 'Wednesday, December 16 at 10:00 AM', es: 'miércoles 16 de diciembre a las 10:00 a.m.' },
    });
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/calendar\/v3\/freeBusy$/);
    assert.deepEqual(calls[0].body.items, [{ id: 'primary' }]);
    assert.equal(calls[0].body.timeZone, LA);
    assert.equal(calls[0].auth, 'Bearer access-1');
  });

  const offered = [at('2026-12-16T17:00:00Z'), at('2026-12-17T21:00:00Z'), at('2026-12-18T17:00:00Z')].map((start) => toOffered({ start, end: start + 60 * 60_000 }, LA));
  const holding = (body: string) => ({ slots: offered, body, now: T0 + 6 * 60_000, timeZone: LA, language: 'en' as const, who: 'Ana Rider' });

  test('holding re-checks: a time taken since the draft is reported, a free one gets a tentative hold, a deleted one is left alone', async () => {
    const { api, calls } = fakeCalendar([{ start: '2026-12-16T17:30:00Z', end: '2026-12-16T18:00:00Z' }]);
    const none = await holdOffered(api, holding('Come by whenever.'));
    assert.deepEqual(none, []);
    assert.equal(calls.length, 0);

    const holds = await holdOffered(api, holding('¿Le queda el miércoles 16 de diciembre a las 9 a.m. o el jueves 17 de diciembre a la 1 p.m.?'));
    assert.deepEqual(holds.map((h) => [h.start, h.outcome]), [[at('2026-12-16T17:00:00Z'), 'taken'], [at('2026-12-17T21:00:00Z'), 'held']]);
    assert.equal(calls.filter((c) => c.url.endsWith('/events')).length, 1);
    const event = calls.find((c) => c.url.endsWith('/calendars/primary/events'))!.body as { summary: string; status: string; transparency: string; start: { dateTime: string; timeZone: string } };
    assert.equal(event.summary, 'Held for Ana Rider');
    assert.equal(event.status, 'tentative');
    assert.equal(event.transparency, 'opaque');
    assert.deepEqual(event.start, { dateTime: '2026-12-17T21:00:00.000Z', timeZone: LA });
  });

  test('a hold that fails is reported, never thrown, and the other times still get held', async () => {
    let posts = 0;
    const http = (async (input: string | URL | Request) => {
      if (String(input).endsWith('/freeBusy')) return new Response(JSON.stringify({ calendars: { primary: { busy: [] } } }), { status: 200 });
      return new Response('{}', { status: posts++ === 0 ? 500 : 200 });
    }) as typeof fetch;
    const holds = await holdOffered(calendarApi(async () => 'a', http), holding('Wednesday, December 16 at 9:00 AM or Friday, December 18 at 9:00 AM?'));
    assert.deepEqual(holds.map((h) => h.outcome), ['failed', 'held']);
  });

  test('a calendar that can\'t be read or reached marks every still-offered time failed', async () => {
    const down = (async () => new Response('{}', { status: 503 })) as typeof fetch;
    const body = 'Wednesday, December 16 at 9:00 AM?';
    assert.deepEqual((await holdOffered(calendarApi(async () => 'a', down), holding(body))).map((h) => h.outcome), ['failed']);
    assert.deepEqual((await holdOffered(null, holding(body))).map((h) => h.outcome), ['failed']);
  });

  test('an unreadable calendar is an error, not a wide-open week', async () => {
    const http = (async () => new Response(JSON.stringify({ calendars: { primary: { errors: [{ reason: 'notFound' }] } } }), { status: 200 })) as typeof fetch;
    await assert.rejects(offerTimes(calendarApi(async () => 'a', http), { now: T0, timeZone: LA }), /unreadable/);
  });
});
