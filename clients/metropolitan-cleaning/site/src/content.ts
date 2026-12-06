import type { JobType } from './chat/flow'

// Pressure washing leads: the owner wants it to be the main focus (2026-12-06).
// Copy rules: short, direct, real. Nothing here may claim a license, insurance,
// client, statistic or review until the owner confirms it (see PLAN.md).

export type Service = {
  id: Exclude<JobType, 'other'>
  slug: string
  title: string
  tag?: string
  line: string
  bullets: string[]
  art: string
  detail: { heading: string; intro: string; blocks: { title: string; when?: string; items: string[] }[]; note?: string }
}

export const services: Service[] = [
  {
    id: 'pressure',
    slug: 'pressure-washing',
    title: 'Pressure washing',
    tag: 'Our specialty',
    line: 'Sidewalks, storefronts, garages and building exteriors.',
    bullets: ['Sidewalks and entries', 'Garages and loading areas', 'Planned around SF storm-drain rules'],
    art: '/art/pressure.webp',
    detail: {
      heading: 'Concrete back to clean.',
      intro: 'Tell us the surface and roughly how much of it.',
      blocks: [
        { title: 'Surfaces', items: ['Sidewalks and entries', 'Storefronts', 'Garages and loading areas', 'Building exteriors'] },
        {
          title: 'San Francisco rules',
          items: [
            'The city does not allow wash water in storm drains. We plan each job around that.',
            'In SF, the sidewalk in front of a building is the owner’s to keep clean.',
          ],
        },
      ],
    },
  },
  {
    id: 'post',
    slug: 'post-construction',
    title: 'Post-construction cleanup',
    tag: 'For contractors',
    line: 'Rough, final and touch-up cleans, timed to your schedule.',
    bullets: ['Debris and dust out', 'Glass, fixtures and floors', 'Ready for the walkthrough'],
    art: '/art/post.webp',
    detail: {
      heading: 'Three cleans, one handover.',
      intro: 'Book one phase or all three. Tell us where the job stands and the date you need to hit.',
      blocks: [
        {
          title: 'Rough clean',
          when: 'While the trades are still working',
          items: ['Debris and trash out', 'Boxes, wrap and stickers off', 'First sweep and dust pass'],
        },
        {
          title: 'Final clean',
          when: 'Once the finishes are in',
          items: [
            'Fine dust, top to bottom',
            'Glass, frames and window tracks',
            'Fixtures, cabinets inside and out',
            'Restrooms and floors',
          ],
        },
        {
          title: 'Touch-up',
          when: 'Right before the walkthrough or move-in',
          items: ['Settled dust and smudges', 'Glass polished', 'Every room checked again'],
        },
      ],
      note: 'For a fast quote, send the address, square footage, phase and target date.',
    },
  },
  {
    id: 'commercial',
    slug: 'commercial-cleaning',
    title: 'Commercial cleaning',
    line: 'Offices, retail and shared spaces, cleaned on a set schedule.',
    bullets: ['One time or recurring', 'Offices, retail, common areas', 'Free walkthrough, then a quote'],
    art: '/art/commercial.webp',
    detail: {
      heading: 'A clean building, on schedule.',
      intro: 'Tell us the space and how often. We walk it for free, then send you a quote.',
      blocks: [
        { title: 'Where', items: ['Offices', 'Retail and storefronts', 'Lobbies and common areas'] },
        { title: 'What', items: ['Floors', 'Restrooms', 'Glass and entries', 'Trash out'] },
        { title: 'How often', items: ['One time', 'Weekly', 'Several times a week'] },
      ],
    },
  },
]

export const steps = [
  { title: 'Tell us the job', line: 'Type, size, place and date. About a minute in the quote chat, or call.' },
  { title: 'Free walkthrough', line: 'We see the site, then send you a quote.' },
  { title: 'We clean', line: 'The crew shows up on the day and works the list.' },
  { title: 'Walk it together', line: 'You check the work with us before we call it done.' },
]

// Real crew media only. To fill a slot: drop the file in public/photos/ and set src (and kind: 'video' for clips).
export type PhotoSlot = { label: string; src?: string; alt?: string; kind?: 'photo' | 'video' }
export const photoSlots: PhotoSlot[] = [
  { label: 'Crew photo coming' },
  { label: 'Job site video coming', kind: 'video' },
  { label: 'Before and after coming' },
]

// What a contractor can send so the first number comes back fast.
export const quoteNeeds = [
  { title: 'Phase', line: 'Rough, final or touch-up.' },
  { title: 'Square footage', line: 'A rough number is fine.' },
  { title: 'Address', line: 'Where the job is.' },
  { title: 'Target date', line: 'Walkthrough or move-in day.' },
]
