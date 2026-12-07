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
  // From the owner (2026-12-06): Monday to Saturday 3am–9pm, closed Sunday.
  hoursLabel: 'Mon–Sat, 3am–9pm',
  years: '25+',
}

const OPENS = 3
const CLOSES = 21

function sfClock(now: Date): { weekday: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now)
  return {
    weekday: parts.find((p) => p.type === 'weekday')?.value ?? '',
    hour: Number(parts.find((p) => p.type === 'hour')?.value ?? 0),
  }
}

// Open Monday to Saturday 3:00–21:00, San Francisco time.
export function isOpenNow(now = new Date()): boolean {
  const { weekday, hour } = sfClock(now)
  return weekday !== 'Sun' && hour >= OPENS && hour < CLOSES
}

// Short status line for the hero, in San Francisco time.
export function statusLine(now = new Date()): { open: boolean; text: string } {
  if (isOpenNow(now)) return { open: true, text: 'Open now until 9pm' }
  const { weekday, hour } = sfClock(now)
  const beforeOpening = weekday !== 'Sun' && hour < OPENS
  const nextIsMonday = weekday === 'Sun' || (weekday === 'Sat' && !beforeOpening)
  const when = beforeOpening ? 'today at 3am' : nextIsMonday ? 'Monday at 3am' : 'tomorrow at 3am'
  return { open: false, text: `Closed now. Opens ${when}` }
}
