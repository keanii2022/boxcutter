import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { holdOffered, openSlots, toOffered, zonedTime, type CalendarApi, type Span } from './calendar.ts';

const LA = 'America/Los_Angeles';
const HOUR = 60 * 60_000;

const local = (at: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: LA, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', month: 'numeric', day: 'numeric' }).formatToParts(at).map((x) => [x.type, x.value]));
  return { weekday: p.weekday, time: `${p.hour}:${p.minute}`, day: `${p.month}/${p.day}` };
};

const at = (iso: string) => Date.parse(iso);

describe('calendar: slot math at the edges', () => {
  for (const [label, now] of [
    ['week of spring forward', at('2026-03-06T10:00:00-08:00')],
    ['week of fall back', at('2026-10-30T10:00:00-07:00')],
    ['Kolkata (no DST, half-hour offset)', at('2026-12-15T10:00:00+05:30')],
  ] as const) {
    test(`${label}: every offered slot is a weekday, starts >= 09:00 and ends <= 17:00 local`, () => {
      const tz = label.startsWith('Kolkata') ? 'Asia/Kolkata' : LA;
      // 14-day horizon starting Friday: 9 workdays with a slot.
      const slots = openSlots({ now, timeZone: tz, busy: [], count: 20 });
      assert.equal(slots.length, 9);
      for (const s of slots) {
        const fmt = (t: number) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(t);
        const get = (t: number, k: string) => fmt(t).find((p) => p.type === k)?.value;
        assert.ok(!['Sat', 'Sun'].includes(get(s.start, 'weekday')!), `weekend slot ${new Date(s.start).toISOString()}`);
        const start = `${get(s.start, 'hour')}:${get(s.start, 'minute')}`;
        const end = `${get(s.end, 'hour')}:${get(s.end, 'minute')}`;
        assert.ok(start >= '09:00' && end <= '17:00' && end > start, `slot ${start}-${end}`);
        assert.equal(s.end - s.start, HOUR);
        assert.ok(s.start >= now + 12 * HOUR);
      }
    });
  }

  test('the Monday after spring forward offers 9 AM PDT (16:00Z), not 8 or 10', () => {
    const [first] = openSlots({ now: at('2026-03-06T10:00:00-08:00'), timeZone: LA, busy: [] });
    assert.equal(new Date(first.start).toISOString(), '2026-03-09T16:00:00.000Z');
  });

  test('the Monday after fall back offers 9 AM PST (17:00Z)', () => {
    const [first] = openSlots({ now: at('2026-10-30T10:00:00-07:00'), timeZone: LA, busy: [] });
    assert.equal(new Date(first.start).toISOString(), '2026-11-02T17:00:00.000Z');
  });

  const MON = (h: number, m = 0) => zonedTime(2026, 12, 21, h * 60 + m, LA);
  const NOW = at('2026-12-18T10:00:00-08:00'); // Friday: first workday is Mon Dec 21

  test('a busy block ending exactly at 10:00 leaves 10:00 free', () => {
    const [first] = openSlots({ now: NOW, timeZone: LA, busy: [{ start: MON(9), end: MON(10) }] });
    assert.deepEqual(local(first.start), { weekday: 'Mon', time: '10:00', day: '12/21' });
  });

  test('overlapping busy blocks are both honored: first free is 12:00', () => {
    const busy: Span[] = [{ start: MON(9), end: MON(11) }, { start: MON(10, 30), end: MON(12) }];
    const [first] = openSlots({ now: NOW, timeZone: LA, busy });
    assert.equal(local(first.start).time, '12:00');
  });

  test('the last slot of the day (16:00-17:00) is offered; nothing spills past 17:00', () => {
    const [first] = openSlots({ now: NOW, timeZone: LA, busy: [{ start: MON(9), end: MON(16) }] });
    assert.deepEqual(local(first.start), { weekday: 'Mon', time: '16:00', day: '12/21' });
    const [none] = openSlots({ now: NOW, timeZone: LA, busy: [{ start: MON(9), end: MON(16, 1) }] });
    assert.equal(local(none.start).day, '12/22');
  });

  test('an all-day event (local midnight to midnight) blocks the whole day', () => {
    const allDay = { start: zonedTime(2026, 12, 21, 0, LA), end: zonedTime(2026, 12, 22, 0, LA) };
    const [first] = openSlots({ now: NOW, timeZone: LA, busy: [allDay] });
    assert.equal(local(first.start).day, '12/22');
  });

  test('odd working hours: 90-minute slots never pass the close', () => {
    const slots = openSlots({ now: NOW, timeZone: LA, busy: [], hours: { days: [1], start: '08:30', end: '12:00' }, slotMinutes: 90, count: 5 });
    for (const s of slots) assert.ok(local(s.end).time <= '12:00', local(s.end).time);
  });

  test('holding re-checks every time against the calendar and never double-books a slot taken since', async () => {
    const slot = toOffered({ start: MON(9), end: MON(10) }, LA);
    const held: Span[] = [];
    const api: CalendarApi = {
      async busy() { return [{ start: MON(9, 30), end: MON(9, 45) }]; },
      async hold(span) { held.push(span); },
    };
    const holds = await holdOffered(api, { slots: [slot], body: `How about ${slot.labels.en}?`, now: NOW, timeZone: LA, language: 'en', who: 'Ana' });
    assert.deepEqual(holds.map((h) => h.outcome), ['taken']);
    assert.equal(held.length, 0);
  });

  test('a past slot is never held even if the body still says it', async () => {
    const slot = toOffered({ start: MON(9), end: MON(10) }, LA);
    let calls = 0;
    const api: CalendarApi = { async busy() { calls++; return []; }, async hold() { calls++; } };
    const holds = await holdOffered(api, { slots: [slot], body: slot.labels.en, now: MON(9), timeZone: LA, language: 'en', who: 'Ana' });
    assert.deepEqual(holds, []);
    assert.equal(calls, 0);
  });
});
