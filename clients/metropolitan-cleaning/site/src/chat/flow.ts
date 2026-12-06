// Scripted quote chat. Runs fully offline: no API, no backend.
// Each step asks one thing. Answers come from chips or typed text.

export type JobType = 'post' | 'commercial' | 'pressure' | 'other'

export type Answers = {
  job?: JobType
  jobLabel?: string
  detail?: string
  size?: string
  where?: string
  when?: string
  route?: 'walkthrough' | 'call'
  day?: string
  time?: string
  name?: string
  phone?: string
}

export type StepId =
  | 'job'
  | 'detail'
  | 'size'
  | 'where'
  | 'when'
  | 'route'
  | 'day'
  | 'time'
  | 'name'
  | 'phone'
  | 'done'
  | 'call'

export type Step = {
  id: StepId
  say: string[]
  chips?: string[]
  input?: { placeholder: string; type?: 'text' | 'tel'; autoComplete?: string }
}

// The walkthrough is a request, not a confirmed booking: the wording must never say booked.
export const PICK_TIME = 'Pick a time'

const JOBS: { label: string; value: JobType }[] = [
  { label: 'Pressure washing', value: 'pressure' },
  { label: 'Post-construction cleanup', value: 'post' },
  { label: 'Commercial cleaning', value: 'commercial' },
  { label: 'Something else', value: 'other' },
]

export function jobFromText(text: string): JobType {
  const t = text.toLowerCase()
  const exact = JOBS.find((j) => j.label.toLowerCase() === t)
  if (exact) return exact.value
  if (/(construct|remodel|reno|build|gc\b|contractor|punch|turnover|final clean|rough)/.test(t)) return 'post'
  if (/(pressure|power ?wash|sidewalk|garage|gum|graffiti|exterior)/.test(t)) return 'pressure'
  if (/(office|janitor|commercial|nightly|weekly|building|store|retail)/.test(t)) return 'commercial'
  return 'other'
}

function detailStep(job?: JobType): Step {
  switch (job) {
    case 'post':
      return {
        id: 'detail',
        say: ['Which phase?'],
        chips: ['Rough clean', 'Final clean', 'Touch-up before move-in', 'All three', 'Not sure yet'],
      }
    case 'commercial':
      return {
        id: 'detail',
        say: ['How often?'],
        chips: ['One time', 'Weekly', 'A few times a week', 'Nightly'],
      }
    case 'pressure':
      return {
        id: 'detail',
        say: ['What needs washing?'],
        chips: ['Sidewalk or storefront', 'Garage or parking', 'Building exterior', 'Something else'],
      }
    default:
      return {
        id: 'detail',
        say: ['Tell me a little about it.'],
        input: { placeholder: 'What needs cleaning?' },
      }
  }
}

function sizeStep(job?: JobType): Step {
  if (job === 'pressure') {
    return {
      id: 'size',
      say: ['Roughly how big?'],
      chips: ['One storefront', 'Half a block', 'A full lot or garage', 'Not sure'],
    }
  }
  return {
    id: 'size',
    say: ['Roughly how big?'],
    chips: ['Under 2,000 sq ft', '2,000–10,000 sq ft', '10,000–50,000 sq ft', 'Bigger', 'Not sure'],
  }
}

// Next five weekdays, labeled like "Mon, Dec 8".
export function nextWeekdays(from = new Date(), count = 5): string[] {
  const out: string[] = []
  const d = new Date(from)
  while (out.length < count) {
    d.setDate(d.getDate() + 1)
    const day = d.getDay()
    if (day === 0 || day === 6) continue
    out.push(d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))
  }
  return out
}

export function stepFor(id: StepId, a: Answers): Step {
  switch (id) {
    case 'job':
      return {
        id,
        say: ['Hi. What’s the job?'],
        chips: JOBS.map((j) => j.label),
      }
    case 'detail':
      return detailStep(a.job)
    case 'size':
      return sizeStep(a.job)
    case 'where':
      return {
        id,
        say: ['Where is it?'],
        input: { placeholder: 'Address or neighborhood', autoComplete: 'street-address' },
        chips: ['San Francisco', 'Elsewhere in the Bay Area'],
      }
    case 'when':
      return {
        id,
        say: ['When do you need it done?'],
        chips: ['This week', 'In the next 2 weeks', 'This month', a.job === 'post' ? 'Just bidding' : 'Just planning'],
      }
    case 'route':
      return {
        id,
        say: ['Got it. The walkthrough is free, then we send you a quote.', 'Pick a time for that, or call?'],
        chips: [PICK_TIME, 'Call now'],
      }
    case 'day':
      return { id, say: ['Pick a day.'], chips: nextWeekdays() }
    case 'time':
      return { id, say: ['What time works?'], chips: ['8–10am', '10am–12pm', '1–3pm', '3–5pm'] }
    case 'name':
      return { id, say: ['Your name and company?'], input: { placeholder: 'Name, company', autoComplete: 'name' } }
    case 'phone':
      return {
        id,
        say: ['Best number to call you back?'],
        input: { placeholder: '(415) 555-0123', type: 'tel', autoComplete: 'tel' },
      }
    case 'done':
      return { id, say: ['Not sent yet. Tap Send by text and it goes from your phone to ours.'] }
    case 'call':
      return { id, say: ['Here’s what to mention when you call.'] }
  }
}

// A request sent by text already carries the sender's number, so phones skip the phone step.
export function nextId(current: StepId, a: Answers, askPhone = true): StepId {
  switch (current) {
    case 'job':
      return 'detail'
    case 'detail':
      return 'size'
    case 'size':
      return 'where'
    case 'where':
      return 'when'
    case 'when':
      return 'route'
    case 'route':
      return a.route === 'call' ? 'call' : 'day'
    case 'day':
      return 'time'
    case 'time':
      return 'name'
    case 'name':
      return askPhone ? 'phone' : 'done'
    default:
      return 'done'
  }
}

export function applyAnswer(id: StepId, text: string, a: Answers): Answers {
  const next = { ...a }
  switch (id) {
    case 'job':
      next.job = jobFromText(text)
      next.jobLabel = JOBS.find((j) => j.value === next.job && next.job !== 'other')?.label ?? text
      break
    case 'detail':
      next.detail = text
      break
    case 'size':
      next.size = text
      break
    case 'where':
      next.where = text
      break
    case 'when':
      next.when = text
      break
    case 'route':
      next.route = /call|talk|phone/i.test(text) ? 'call' : 'walkthrough'
      break
    case 'day':
      next.day = text
      break
    case 'time':
      next.time = text
      break
    case 'name':
      next.name = text
      break
    case 'phone':
      next.phone = text
      break
  }
  return next
}

export function phoneLooksValid(text: string): boolean {
  return text.replace(/\D/g, '').length >= 10
}

export function summaryLines(a: Answers): [string, string][] {
  const rows: [string, string][] = []
  if (a.jobLabel) rows.push(['Job', a.jobLabel])
  if (a.detail) rows.push([a.job === 'post' ? 'Phase' : a.job === 'commercial' ? 'How often' : 'Details', a.detail])
  if (a.size) rows.push(['Size', a.size])
  if (a.where) rows.push(['Where', a.where])
  if (a.when) rows.push(['When', a.when])
  if (a.route === 'walkthrough' && a.day) rows.push(['Preferred time', `${a.day}, ${a.time ?? ''}`.trim()])
  if (a.name) rows.push(['Name', a.name])
  if (a.phone) rows.push(['Phone', a.phone])
  return rows
}

function summaryHead(a: Answers): string {
  return a.route === 'walkthrough' ? 'Walkthrough request' : 'Quote request'
}

export function summarySubject(a: Answers): string {
  return a.jobLabel ? `${summaryHead(a)}: ${a.jobLabel}` : summaryHead(a)
}

export function summaryText(a: Answers): string {
  const head = summaryHead(a)
  return [head, ...summaryLines(a).map(([k, v]) => `${k}: ${v}`)].join('\n')
}
