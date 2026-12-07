// Every fact here must come from the current site or from the owner. No invented claims.
export const business = {
  name: 'Metropolitan Commercial Cleaning INC',
  shortName: 'Metropolitan',
  phoneDisplay: '415-678-6348',
  phoneHref: 'tel:+14156786348',
  smsHref: 'sms:+14156786348',
  // From the owner (2026-12-06): where quote requests go.
  email: 'antezanamcc@gmail.com',
  city: 'San Francisco',
  area: 'Up to 100 miles around SF',
  hoursLabel: 'Mon–Fri, 8am–5pm',
  // From the owner (2026-12-06). Office hours stay weekdays; emergencies are any day.
  emergency: 'Emergency service, 7 days a week',
  years: '25+',
}

// Office hours in San Francisco time: weekdays 8:00–17:00.
export function isOpenNow(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? ''
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const weekend = weekday === 'Sat' || weekday === 'Sun'
  return !weekend && hour >= 8 && hour < 17
}

// Short status line for the hero and contact block, in San Francisco time.
export function statusLine(now = new Date()): { open: boolean; text: string } {
  if (isOpenNow(now)) return { open: true, text: 'Open now until 5pm' }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? ''
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const beforeOpening = hour < 8 && weekday !== 'Sat' && weekday !== 'Sun'
  const nextIsMonday = weekday === 'Sat' || weekday === 'Sun' || (weekday === 'Fri' && !beforeOpening)
  const when = beforeOpening ? 'today at 8am' : nextIsMonday ? 'Monday at 8am' : 'tomorrow at 8am'
  return { open: false, text: `Closed now. Opens ${when}` }
}
