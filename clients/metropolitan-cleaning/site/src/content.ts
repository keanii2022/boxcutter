import type { JobType } from './chat/flow'

// Pressure washing leads: the owner wants it to be the main focus (2026-12-06).
// Copy rules: short, direct, real. Nothing here may claim a license, insurance,
// client, statistic or review until the owner confirms it (see PLAN.md).

export type Service = {
  id: Exclude<JobType, 'other'>
  slug: string
  title: string
  // Shorter name for the narrow shelf tile.
  short?: string
  tag?: string
  line: string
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
    art: '/art/pressure-float.webp',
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
    short: 'Post-construction',
    tag: 'For contractors',
    line: 'Rough, final and touch-up cleans, timed to your schedule.',
    art: '/art/post-float.webp',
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
    art: '/art/commercial-float.webp',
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

// Why pick Metropolitan: only things the owner has confirmed (2026-12-06). One shows at a time.
export const reasons: { lead: string; rest: string }[] = [
  { lead: '25+ years', rest: 'in San Francisco' },
  { lead: 'Emergency service', rest: 'just call' },
  { lead: 'Free walkthrough', rest: 'and a written quote' },
  { lead: 'A final walk', rest: 'of the job, with you' },
  { lead: 'One time or recurring', rest: 'your call' },
]

// The owner's process, confirmed 2026-12-06. One quiet line under the hero button.
export const promises = ['Free walkthrough', 'Written quote', 'Final walk with you']

// Real crew media only. To fill a slot: drop the file in public/photos/ and set src (and kind: 'video' for clips).
export type PhotoSlot = { label: string; src?: string; alt?: string; kind?: 'photo' | 'video' | 'pair' }
export const photoSlots: PhotoSlot[] = [
  { label: 'Crew photo coming' },
  { label: 'Job site video coming', kind: 'video' },
  { label: 'Before and after coming', kind: 'pair' },
]

// One real job, shot from the same spot before and after. Set both paths (files go in public/photos/)
// and the drag-to-compare slider replaces the placeholder. Never a render: this is the proof.
export const beforeAfter: { before?: string; after?: string; alt: string; caption?: string } = {
  alt: 'The same spot before and after pressure washing',
}

// Who built the site: one quiet line at the very bottom, like "Powered by Wix" (Keani).
export const madeBy = { lead: 'Website Experience made by', name: 'BoxCutterSF', href: 'https://boxcuttersf.com' }
