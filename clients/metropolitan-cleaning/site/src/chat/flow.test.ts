import { describe, expect, it } from 'vitest'
import { isOpenNow, statusLine } from '../business'
import { applyAnswer, jobFromText, nextId, nextWeekdays, phoneLooksValid, stepFor, summaryText, type Answers, type StepId } from './flow'

describe('job detection', () => {
  it('reads the chips exactly', () => {
    expect(jobFromText('Post-construction cleanup')).toBe('post')
    expect(jobFromText('Commercial cleaning')).toBe('commercial')
    expect(jobFromText('Pressure washing')).toBe('pressure')
    expect(jobFromText('Something else')).toBe('other')
  })
  it('reads typed trade words', () => {
    expect(jobFromText('final clean on a TI remodel')).toBe('post')
    expect(jobFromText('sidewalk needs power washing')).toBe('pressure')
    expect(jobFromText('nightly office janitorial')).toBe('commercial')
    expect(jobFromText('hello')).toBe('other')
  })
})

describe('conversation order', () => {
  const walk = (route: string, askPhone = true): StepId[] => {
    let a: Answers = {}
    let id: StepId = 'job'
    const seen: StepId[] = [id]
    const replies: Partial<Record<StepId, string>> = {
      job: 'Post-construction cleanup',
      detail: 'Final clean',
      size: '2,000–10,000 sq ft',
      where: 'SoMa',
      when: 'This week',
      route,
      day: 'Mon, Dec 7',
      time: '8–10am',
      name: 'Sam',
      phone: '415 555 0123',
    }
    while (id !== 'done' && id !== 'call') {
      a = applyAnswer(id, replies[id]!, a)
      id = nextId(id, a, askPhone)
      seen.push(id)
    }
    return seen
  }
  it('books a walkthrough, contact details last', () => {
    expect(walk('Pick a time')).toEqual(['job', 'detail', 'size', 'where', 'when', 'route', 'day', 'time', 'name', 'phone', 'done'])
  })
  it('skips the phone number when the request goes by text', () => {
    expect(walk('Pick a time', false)).toEqual(['job', 'detail', 'size', 'where', 'when', 'route', 'day', 'time', 'name', 'done'])
  })
  it('never says a walkthrough is booked', () => {
    const ids: StepId[] = ['route', 'day', 'time', 'name', 'phone', 'done', 'call']
    for (const id of ids) {
      const step = stepFor(id, { job: 'post', route: 'walkthrough' })
      expect([...step.say, ...(step.chips ?? [])].join(' ')).not.toMatch(/book/i)
    }
  })
  it('goes straight to the phone when asked', () => {
    expect(walk('Call now')).toEqual(['job', 'detail', 'size', 'where', 'when', 'route', 'call'])
  })
  it('asks one thing per step and always offers a way to answer', () => {
    const ids: StepId[] = ['job', 'detail', 'size', 'where', 'when', 'route', 'day', 'time', 'name', 'phone']
    for (const job of ['post', 'commercial', 'pressure', 'other'] as const) {
      for (const id of ids) {
        const step = stepFor(id, { job })
        expect(step.say.length).toBeGreaterThan(0)
        expect(Boolean(step.chips?.length) || Boolean(step.input)).toBe(true)
      }
    }
  })
  it('asks post-construction jobs for the phase', () => {
    expect(stepFor('detail', { job: 'post' }).chips).toContain('Final clean')
  })
})

describe('details', () => {
  it('offers five weekdays, never a weekend', () => {
    const friday = new Date(2026, 11, 4, 12)
    const days = nextWeekdays(friday)
    expect(days).toHaveLength(5)
    expect(days[0]).toMatch(/^Mon/)
    expect(days.some((d) => /^(Sat|Sun)/.test(d))).toBe(false)
  })
  it('wants a full phone number', () => {
    expect(phoneLooksValid('415 555 0123')).toBe(true)
    expect(phoneLooksValid('(415) 555-0123')).toBe(true)
    expect(phoneLooksValid('555 0123')).toBe(false)
  })
  it('writes a summary someone can text', () => {
    const text = summaryText({
      job: 'post', jobLabel: 'Post-construction cleanup', detail: 'Final clean', size: 'Not sure', where: 'SoMa',
      when: 'This week', route: 'walkthrough', day: 'Mon, Dec 7', time: '8–10am', name: 'Sam', phone: '415 555 0123',
    })
    expect(text.split('\n')[0]).toBe('Walkthrough request')
    expect(text).toContain('Phase: Final clean')
    expect(text).toContain('Preferred time: Mon, Dec 7, 8–10am')
  })
})

describe('hours (San Francisco time)', () => {
  // 2026-12-07 is a Monday. PST is UTC-8.
  it('is open from 3am', () => {
    const fourAm = new Date('2026-12-07T12:00:00Z') // Mon 4am
    expect(isOpenNow(fourAm)).toBe(true)
    expect(statusLine(fourAm).text).toBe('Open now until 9pm')
  })
  it('before 3am says today', () => {
    const twoAm = new Date('2026-12-07T10:00:00Z') // Mon 2am
    expect(isOpenNow(twoAm)).toBe(false)
    expect(statusLine(twoAm).text).toBe('Closed now. Opens today at 3am')
  })
  it('is closed at 9pm, opens tomorrow', () => {
    const ninePm = new Date('2026-12-08T05:00:00Z') // Mon 9pm
    expect(isOpenNow(ninePm)).toBe(false)
    expect(statusLine(ninePm).text).toBe('Closed now. Opens tomorrow at 3am')
  })
  it('is open Saturday, then points to Monday', () => {
    expect(isOpenNow(new Date('2026-12-05T20:00:00Z'))).toBe(true) // Sat noon
    expect(statusLine(new Date('2026-12-06T06:00:00Z')).text).toBe('Closed now. Opens Monday at 3am') // Sat 10pm
    expect(statusLine(new Date('2026-12-06T20:00:00Z')).text).toBe('Closed now. Opens Monday at 3am') // Sun noon
    expect(statusLine(new Date('2026-12-07T09:00:00Z')).text).toBe('Closed now. Opens today at 3am') // Mon 1am
  })
})
