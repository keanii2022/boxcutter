// What the sky over San Francisco is doing right now, worked out from the sun's position (no
// network call). The page follows it: day, a warm dusk look around sunrise and sunset, night.
// It is always San Francisco's sky, wherever the visitor is: it is his city.
//
// index.html carries a small copy of this maths (mccSky) so the right look is on the page before
// the first paint. sky.test.ts checks the two agree; change both together.

export type Phase = 'day' | 'dusk' | 'night'

const LAT = 37.7749
const LNG = -122.4194
const DAY_MS = 86400000
const MIN_MS = 60000
const RAD = Math.PI / 180
// The dusk look runs from a little before the sun crosses the horizon to a little after.
const DAWN_STARTS = -30 * MIN_MS
const DAWN_ENDS = 45 * MIN_MS
const DUSK_STARTS = -45 * MIN_MS
const DUSK_ENDS = 30 * MIN_MS

/** Days since the J2000 epoch (noon, 1 Jan 2000, UTC). */
const toDays = (ms: number) => ms / DAY_MS + 2440587.5 - 2451545
const toMs = (days: number) => (days + 2451545 - 2440587.5) * DAY_MS

/** Sunrise and sunset for solar day `n` (the standard sunrise equation, good to a minute or two). */
export function sunTimes(n: number): { rise: number; set: number } {
  const noon = n + 0.0009 - LNG / 360
  const m = (357.5291 + 0.98560028 * noon) % 360
  const centre = 1.9148 * Math.sin(m * RAD) + 0.02 * Math.sin(2 * m * RAD) + 0.0003 * Math.sin(3 * m * RAD)
  const lambda = (m + centre + 180 + 102.9372) % 360
  const transit = noon + 0.0053 * Math.sin(m * RAD) - 0.0069 * Math.sin(2 * lambda * RAD)
  const dec = Math.asin(Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD))
  const hour = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(LAT * RAD) * Math.sin(dec)) / (Math.cos(LAT * RAD) * Math.cos(dec))) / RAD
  return { rise: toMs(transit - hour / 360), set: toMs(transit + hour / 360) }
}

/** The solar day whose noon is nearest to `ms`. */
export const solarDay = (ms: number) => Math.round(toDays(ms) - 0.0009 + LNG / 360)

/** The phase at `now`, and when it next changes. */
export function sky(now: Date = new Date()): { phase: Phase; next: number } {
  const t = now.getTime()
  const n = solarDay(t)
  const changes: { at: number; to: Phase }[] = []
  for (const day of [n - 1, n, n + 1]) {
    const { rise, set } = sunTimes(day)
    changes.push({ at: rise + DAWN_STARTS, to: 'dusk' }, { at: rise + DAWN_ENDS, to: 'day' }, { at: set + DUSK_STARTS, to: 'dusk' }, { at: set + DUSK_ENDS, to: 'night' })
  }
  let phase: Phase = 'night'
  for (const change of changes) {
    if (change.at > t) return { phase, next: change.at }
    phase = change.to
  }
  return { phase, next: t + DAY_MS }
}
