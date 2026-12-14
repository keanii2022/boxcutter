import type { Language, QuietHours } from './config.ts';

const MINUTE_MS = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function localMinuteOfDay(at: number, timeZone: string): number {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(at));
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  return hour * 60 + minute;
}

function toMinuteOfDay(clock: string): number {
  const [hour, minute] = clock.split(':').map(Number);
  return hour * 60 + minute;
}

export function isQuietTime(at: number, quiet: QuietHours): boolean {
  const start = toMinuteOfDay(quiet.start);
  const end = toMinuteOfDay(quiet.end);
  if (start === end) return false;
  const now = localMinuteOfDay(at, quiet.timeZone);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

// Walks minute by minute instead of doing offset math, so daylight-saving jumps can't skew the answer.
export function quietHoursEnd(at: number, quiet: QuietHours): number {
  let time = at;
  while (isQuietTime(time, quiet)) time = Math.floor(time / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
  return time;
}

export function formatLocalTime(at: number, timeZone: string, language: Language): string {
  return new Intl.DateTimeFormat(language === 'es' ? 'es-US' : 'en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
}
