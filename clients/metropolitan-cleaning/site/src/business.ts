// Every fact here must come from the current site or from the owner. No invented claims.
export const business = {
  name: 'Metropolitan Commercial Cleaning INC',
  shortName: 'Metropolitan',
  phoneDisplay: '415-678-6348',
  phoneHref: 'tel:+14156786348',
  smsHref: 'sms:+14156786348',
  city: 'San Francisco',
  area: 'Up to 100 miles around SF',
  hoursLabel: 'Mon–Fri, 8am–5pm',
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
