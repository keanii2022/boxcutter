// Every kind of work someone can pick at sign-up, plus the words that change with it.
// `trade` is the nearest of the four sample sets the desk's demo wording is written for;
// `visit` and `person` let shared templates (like the reply helper) talk the owner's language.
import { tradeOf } from './trades';
import type { PortalUser, Trade } from './types';

export type Visit = 'appointment' | 'job' | 'order' | 'project' | 'class' | 'booking' | 'session';
export type Person = 'client' | 'customer' | 'patient' | 'student' | 'guest';

export interface Kind {
  label: string;
  group: string;
  trade: Trade;
  visit: Visit;
  person: Person;
}

type Row = [label: string, visit: Visit, person: Person, trade?: Trade];

const GROUPS: [group: string, trade: Trade, rows: Row[]][] = [
  ['Home services', 'handyman', [
    ['Handyman', 'job', 'customer'], ['Plumbing', 'job', 'customer'], ['Electrical', 'job', 'customer'],
    ['Painting', 'job', 'customer'], ['Roofing', 'job', 'customer'], ['HVAC', 'job', 'customer'],
    ['Carpentry', 'job', 'customer'], ['Flooring', 'job', 'customer'], ['Remodeling', 'project', 'customer'],
    ['General contractor', 'project', 'customer'], ['Locksmith', 'job', 'customer'], ['Appliance repair', 'job', 'customer'],
    ['Moving', 'job', 'customer'], ['Junk removal', 'job', 'customer'], ['Pest control', 'job', 'customer'],
    ['Solar install', 'project', 'customer'], ['Pressure washing', 'job', 'customer'], ['Garage doors', 'job', 'customer'],
    ['Window install', 'job', 'customer'], ['Pool service', 'job', 'customer'], ['Tile and stone', 'job', 'customer'],
  ]],
  ['Cleaning', 'cleaner', [
    ['House cleaning', 'appointment', 'client'], ['Office cleaning', 'job', 'client'], ['Move-out cleaning', 'job', 'client'],
    ['Carpet cleaning', 'job', 'customer'], ['Window cleaning', 'job', 'customer'], ['Airbnb turnover', 'job', 'client'],
    ['Laundry and ironing', 'order', 'customer'], ['Car detailing', 'appointment', 'customer'], ['Organizing', 'session', 'client'],
  ]],
  ['Outdoor', 'landscaper', [
    ['Landscaping', 'job', 'customer'], ['Lawn care', 'job', 'customer'], ['Tree service', 'job', 'customer'],
    ['Gardening', 'job', 'customer'], ['Irrigation', 'job', 'customer'], ['Fencing', 'project', 'customer'],
    ['Snow removal', 'job', 'customer'], ['Hardscaping', 'project', 'customer'],
  ]],
  ['Pets', 'groomer', [
    ['Pet grooming', 'appointment', 'client'], ['Dog walking', 'booking', 'client'], ['Pet sitting', 'booking', 'client'],
    ['Dog training', 'session', 'client'], ['Boarding and daycare', 'booking', 'client'], ['Mobile vet', 'appointment', 'client'],
  ]],
  ['Beauty', 'groomer', [
    ['Hair salon', 'appointment', 'client'], ['Barber', 'appointment', 'client'], ['Nails', 'appointment', 'client'],
    ['Lashes and brows', 'appointment', 'client'], ['Makeup artist', 'booking', 'client'], ['Skin care', 'appointment', 'client'],
    ['Tattoo', 'appointment', 'client'], ['Piercing', 'appointment', 'client'], ['Waxing', 'appointment', 'client'],
    ['Braiding', 'appointment', 'client'], ['Spray tan', 'appointment', 'client'],
  ]],
  ['Health and wellness', 'groomer', [
    ['Massage', 'appointment', 'client'], ['Chiropractor', 'appointment', 'patient'], ['Physical therapy', 'appointment', 'patient'],
    ['Acupuncture', 'appointment', 'patient'], ['Dentist', 'appointment', 'patient'], ['Therapist', 'session', 'client'],
    ['Nutritionist', 'session', 'client'], ['Med spa', 'appointment', 'client'], ['Home care', 'booking', 'client'],
    ['Doula', 'booking', 'client'],
  ]],
  ['Fitness', 'groomer', [
    ['Personal trainer', 'session', 'client'], ['Yoga studio', 'class', 'student'], ['Pilates', 'class', 'student'],
    ['Martial arts', 'class', 'student'], ['Gym', 'class', 'customer'], ['Dance studio', 'class', 'student'],
    ['Swim lessons', 'class', 'student'],
  ]],
  ['Food and drink', 'handyman', [
    ['Restaurant', 'order', 'guest'], ['Cafe', 'order', 'customer'], ['Bakery', 'order', 'customer'],
    ['Food truck', 'order', 'customer'], ['Catering', 'booking', 'client'], ['Private chef', 'booking', 'client'],
    ['Meal prep', 'order', 'customer'], ['Bar', 'booking', 'guest'], ['Cake maker', 'order', 'customer'],
    ['Coffee cart', 'booking', 'client'],
  ]],
  ['Shops and makers', 'handyman', [
    ['Boutique', 'order', 'customer'], ['Florist', 'order', 'customer'], ['Online shop', 'order', 'customer'],
    ['Jewelry', 'order', 'customer'], ['Candles and soap', 'order', 'customer'], ['Print shop', 'order', 'customer'],
    ['Thrift and vintage', 'order', 'customer'], ['Tailor', 'order', 'customer'], ['Shoe repair', 'order', 'customer'],
    ['Bike shop', 'order', 'customer'], ['Phone repair', 'order', 'customer'],
  ]],
  ['Auto', 'handyman', [
    ['Auto repair', 'appointment', 'customer'], ['Mobile mechanic', 'job', 'customer'], ['Tires', 'appointment', 'customer'],
    ['Towing', 'job', 'customer'], ['Window tint', 'appointment', 'customer'], ['Body shop', 'job', 'customer'],
  ]],
  ['Events and creative', 'handyman', [
    ['Photographer', 'booking', 'client'], ['Videographer', 'booking', 'client'], ['DJ', 'booking', 'client'],
    ['Event planner', 'project', 'client'], ['Wedding planner', 'project', 'client'], ['Party rentals', 'booking', 'customer'],
    ['Musician', 'booking', 'client'], ['Graphic design', 'project', 'client'], ['Web design', 'project', 'client'],
    ['Interior design', 'project', 'client'],
  ]],
  ['Lessons and care', 'handyman', [
    ['Tutoring', 'session', 'student'], ['Music lessons', 'class', 'student'], ['Driving school', 'class', 'student'],
    ['Childcare', 'booking', 'client'], ['Nanny', 'booking', 'client'], ['Language lessons', 'class', 'student'],
    ['Art classes', 'class', 'student'],
  ]],
  ['Professional', 'handyman', [
    ['Bookkeeping', 'project', 'client'], ['Tax prep', 'appointment', 'client'], ['Real estate', 'appointment', 'client'],
    ['Insurance', 'appointment', 'client'], ['Notary', 'appointment', 'client'], ['Consulting', 'project', 'client'],
    ['Lawyer', 'appointment', 'client'], ['Property management', 'job', 'client'], ['Travel agent', 'booking', 'client'],
  ]],
];

export const KINDS: Kind[] = GROUPS.flatMap(([group, trade, rows]) =>
  rows.map(([label, visit, person, own]) => ({ label, group, trade: own ?? trade, visit, person })));

/** The handful shown before they type anything. */
export const POPULAR = ['House cleaning', 'Handyman', 'Hair salon', 'Landscaping', 'Pet grooming', 'Bakery'];

/** For someone who hasn't started yet: the picker's "Just an idea for now". */
export const IDEA_KIND: Kind = { label: 'Just an idea for now', group: 'Idea', trade: 'handyman', visit: 'job', person: 'customer' };

export const kindByLabel = (label: string | undefined): Kind | undefined =>
  label === IDEA_KIND.label ? IDEA_KIND : KINDS.find((k) => k.label === label);

/** Their own words when nothing in the list fits; the sample wording falls back to general. */
export const customKind = (label: string): Kind => ({ label, group: 'Other', trade: 'handyman', visit: 'job', person: 'customer' });

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

/** Word-start matches first ("dog" finds Dog walking before Hot dog cart), then anywhere. */
export function searchKinds(query: string, limit = 6): Kind[] {
  const q = norm(query);
  if (!q) return [];
  const starts: Kind[] = [];
  const inside: Kind[] = [];
  for (const k of KINDS) {
    const label = norm(k.label);
    const hay = `${label} ${norm(k.group)}`;
    if (label.startsWith(q) || label.split(' ').some((w) => w.startsWith(q))) starts.push(k);
    else if (hay.includes(q)) inside.push(k);
  }
  return [...starts, ...inside].slice(0, limit);
}

// When they never picked a kind of work, the trade the portal already guessed stands in for it.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

/** The words a tool should use for this owner: their picked kind of work, else their guessed trade. */
export function kindOf(user: PortalUser | null): Kind {
  if (user?.kind) return kindByLabel(user.kind) ?? customKind(user.kind);
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

// Typed-in kinds land in 'Other', so their own words are checked too.
const HEALTH_WORDS = /\b(doctor|clinic|medical|medicine|dent|dental|ortho|chiro|therap|counsel|psych|mental|nurs|physio|optom|pediatr|dermat|health|wellness|midwi|doula)/i;

/** Medical and mental-health work, where a public reply must never confirm someone was seen there. */
export const isHealthKind = (kind: Kind) => kind.group === 'Health and wellness' || kind.person === 'patient' || HEALTH_WORDS.test(kind.label);
