import { describe, expect, it } from 'vitest'
import html from '../index.html?raw'
import { sky, solarDay, sunTimes, type Phase } from './sky'

const at = (iso: string) => new Date(iso)
const minutesApart = (a: number, b: string) => Math.abs(a - at(b).getTime()) / 60000

describe('sun over San Francisco', () => {
  it('matches the almanac in winter (7 Dec 2026: up 7:12am, down 4:51pm PST)', () => {
    const { rise, set } = sunTimes(solarDay(at('2026-12-07T20:00:00Z').getTime()))
    expect(minutesApart(rise, '2026-12-07T15:12:00Z')).toBeLessThan(4)
    expect(minutesApart(set, '2026-12-08T00:51:00Z')).toBeLessThan(4)
  })

  it('matches the almanac in summer (21 Jun 2026: up 5:48am, down 8:35pm PDT)', () => {
    const { rise, set } = sunTimes(solarDay(at('2026-06-21T20:00:00Z').getTime()))
    expect(minutesApart(rise, '2026-06-21T12:48:00Z')).toBeLessThan(4)
    expect(minutesApart(set, '2026-06-22T03:35:00Z')).toBeLessThan(4)
  })
})

describe('sky phase', () => {
  // 7 Dec 2026 in San Francisco (PST = UTC-8)
  const cases: [label: string, utc: string, phase: Phase][] = [
    ['3am, when he opens', '2026-12-07T11:00:00Z', 'night'],
    ['6:30am, still dark', '2026-12-07T14:30:00Z', 'night'],
    ['7am, first light', '2026-12-07T15:00:00Z', 'dusk'],
    ['7:40am, sun just up', '2026-12-07T15:40:00Z', 'dusk'],
    ['8:15am', '2026-12-07T16:15:00Z', 'day'],
    ['noon', '2026-12-07T20:00:00Z', 'day'],
    ['3:50pm', '2026-12-07T23:50:00Z', 'day'],
    ['4:30pm, sun low', '2026-12-08T00:30:00Z', 'dusk'],
    ['5:10pm, just set', '2026-12-08T01:10:00Z', 'dusk'],
    ['5:40pm', '2026-12-08T01:40:00Z', 'night'],
    ['9pm, closing', '2026-12-08T05:00:00Z', 'night'],
  ]
  for (const [label, utc, phase] of cases) {
    it(`${label} is ${phase}`, () => expect(sky(at(utc)).phase).toBe(phase))
  }

  it('says when the look next changes, and it really does change then', () => {
    let t = at('2026-12-07T20:00:00Z').getTime()
    const seen: Phase[] = []
    for (let i = 0; i < 8; i++) {
      const now = sky(new Date(t))
      expect(now.next).toBeGreaterThan(t)
      expect(sky(new Date(now.next - 1000)).phase).toBe(now.phase)
      expect(sky(new Date(now.next + 1000)).phase).not.toBe(now.phase)
      seen.push(now.phase)
      t = now.next + 1000
    }
    expect(seen).toEqual(['day', 'dusk', 'night', 'dusk', 'day', 'dusk', 'night', 'dusk'])
  })
})

describe('the copy in index.html', () => {
  it('agrees with sky.ts every 17 minutes across a year', () => {
    const source = html.slice(html.indexOf('function mccSky'), html.indexOf('// end mccSky'))
    const mccSky = new Function(`${source}; return mccSky`)() as (ms: number) => Phase
    let differences = 0
    const start = at('2026-01-01T00:00:00Z').getTime()
    for (let t = start; t < start + 365 * 86400000; t += 17 * 60000) {
      if (mccSky(t) !== sky(new Date(t)).phase) differences++
    }
    expect(differences).toBe(0)
  })
})
