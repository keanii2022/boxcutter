// Demo data for the quotes tool. Invented people for the invented demo business; public repo, nothing real.
import type { Quote, Trade } from '../types';

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();
const dayOn = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

export interface PriceBookItem {
  id: string;
  label: string;
  /** Dollars per counted unit (pet, home, yard). */
  price: number;
  /** Phrases that mean this service, matched as whole words. */
  words: string[];
  /** Earns the book's multi-unit discount, if it has one. */
  multi?: boolean;
  /** A visit of its own: next to it, the multi services ("groom" beside "cat") mean this one instead. */
  alone?: boolean;
}

export interface PriceBook {
  /** Order matters: the parser takes the first match and removes those words, so "flea bath" never also counts as a plain bath. */
  items: PriceBookItem[];
  /** Regex alternation of the things a job counts ("two doodles", "two units"). Without it every line is qty 1. */
  units?: string;
  multiDiscount?: { label: string; price: number };
  /** The one job a won lead is counted as until real bookings exist. */
  typical: string;
}

/** Each trade's price list for the demo parser. The groomer's is Bright Paws Mobile Grooming's. */
export const PRICE_BOOKS: Record<Trade, PriceBook> = {
  groomer: {
    items: [
      { id: 'flea', label: 'Flea bath', price: 70, words: ['flea bath', 'flea treatment', 'fleas', 'flea'] },
      { id: 'cat', label: 'Cat groom', price: 85, words: ['cat groom', 'cat grooming', 'cats', 'cat', 'kitty', 'kitten'], alone: true },
      { id: 'teeth', label: 'Teeth brushing', price: 15, words: ['brush teeth', 'teeth', 'tooth', 'dental'] },
      { id: 'deshed', label: 'De-shed treatment', price: 25, words: ['de-shed', 'deshed', 'de shed', 'shedding', 'undercoat'] },
      { id: 'nails', label: 'Nail trim', price: 20, words: ['nail trim', 'nails', 'nail', 'claws'] },
      { id: 'puppy', label: 'Puppy intro groom', price: 55, words: ['puppy groom', 'first groom', 'puppies', 'puppy'], multi: true },
      { id: 'full', label: 'Full groom', price: 95, words: ['full groom', 'grooming', 'groom', 'haircut', 'cut'], multi: true },
      { id: 'bath', label: 'Bath and brush', price: 60, words: ['bath and brush', 'bath', 'wash', 'brush'], multi: true },
    ],
    units: 'dogs?|pups?|puppy|puppies|doodles?|poodles?|huskies|husky|labs?|retrievers?|shepherds?|terriers?|schnauzers?|corgis?|goldens?|cats?|kittens?|kitty|kitties|pets?',
    multiDiscount: { label: 'Second dog discount', price: -15 },
    typical: 'full',
  },
  cleaner: {
    items: [
      { id: 'move', label: 'Move-out clean', price: 320, words: ['move-out clean', 'move out clean', 'move-out', 'move out', 'moving out'] },
      { id: 'deep', label: 'Deep clean', price: 240, words: ['deep clean', 'deep cleaning', 'deep'] },
      { id: 'oven', label: 'Inside the oven', price: 40, words: ['oven'] },
      { id: 'fridge', label: 'Inside the fridge', price: 35, words: ['fridge', 'refrigerator'] },
      { id: 'windows', label: 'Inside windows', price: 60, words: ['windows', 'window'] },
      { id: 'standard', label: 'Standard clean', price: 140, words: ['standard clean', 'regular clean', 'cleaning', 'clean'] },
    ],
    units: 'homes?|houses?|apartments?|units?|condos?|offices?',
    typical: 'standard',
  },
  landscaper: {
    items: [
      { id: 'cleanup', label: 'Yard cleanup', price: 180, words: ['yard cleanup', 'cleanup', 'clean-up', 'clean up', 'leaves', 'leaf'] },
      { id: 'hedges', label: 'Hedge trimming', price: 75, words: ['hedge trimming', 'trim hedges', 'hedges', 'hedge', 'shrubs'] },
      { id: 'tree', label: 'Tree trim', price: 150, words: ['tree trim', 'trees', 'tree'] },
      { id: 'mulch', label: 'Fresh mulch', price: 120, words: ['fresh mulch', 'mulching', 'mulch'] },
      { id: 'aerate', label: 'Lawn aeration', price: 90, words: ['aeration', 'aerate'] },
      { id: 'mow', label: 'Mow and edge', price: 55, words: ['mow and edge', 'mowing', 'mow', 'edging', 'edge', 'lawn'] },
    ],
    units: 'yards?|lawns?|properties|lots?',
    typical: 'mow',
  },
  handyman: {
    items: [
      { id: 'tv', label: 'Mount a TV', price: 120, words: ['mount a tv', 'mount the tv', 'tv', 'television'] },
      { id: 'shelves', label: 'Hang shelves', price: 85, words: ['hang shelves', 'shelves', 'shelf'] },
      { id: 'drywall', label: 'Drywall patch', price: 140, words: ['drywall patch', 'patch drywall', 'drywall', 'patch', 'hole'] },
      { id: 'paint', label: 'Paint a room', price: 350, words: ['paint a room', 'painting', 'paint'] },
      { id: 'faucet', label: 'Faucet repair', price: 95, words: ['leaky faucet', 'faucet', 'leaky', 'leak', 'sink'] },
      { id: 'door', label: 'Door fix', price: 80, words: ['doors', 'door', 'hinge'] },
      { id: 'hour', label: 'Handyman hour', price: 75, words: ['handyman hour', 'odd jobs', 'hours', 'hour'] },
    ],
    typical: 'faucet',
  },
};

export const typicalTicket = (trade: Trade) => {
  const book = PRICE_BOOKS[trade];
  return book.items.find((i) => i.id === book.typical)?.price ?? 0;
};

export const DEMO_QUOTES: Quote[] = [
  {
    id: 'q1030', number: 1030, customerName: 'Maria Lopez', customerId: 'cu1',
    spoken: 'Bath and nails for Maria’s dog',
    items: [
      { id: 'l1', label: 'Bath and brush', qty: 1, price: 60 },
      { id: 'l2', label: 'Nail trim', qty: 1, price: 20 },
      { id: 'l3', label: 'Teeth brushing', qty: 1, price: 15 },
    ],
    stage: 'paid', createdAt: daysAgo(16), sentAt: daysAgo(16), openedAt: daysAgo(15), acceptedAt: daysAgo(15),
    invoicedAt: daysAgo(9), dueOn: dayOn(5), paidAt: daysAgo(6), chasers: [],
  },
  {
    id: 'q1031', number: 1031, customerName: 'Sam Whitaker', customerId: 'cu7',
    spoken: 'Full groom for two doodles Saturday',
    items: [
      { id: 'l1', label: 'Full groom', qty: 2, price: 95 },
      { id: 'l2', label: 'Second dog discount', qty: 1, price: -15 },
    ],
    stage: 'sent', createdAt: daysAgo(5), sentAt: daysAgo(5),
    chasers: [{
      id: 'c1', at: daysAgo(1), status: 'waiting',
      body: 'Hi Sam, just checking the quote for the two doodles came through. Happy to hold a Saturday spot for you. Thanks, Bright Paws',
    }],
  },
  {
    id: 'q1032', number: 1032, customerName: 'Ben Carter', customerId: 'cu9',
    items: [
      { id: 'l1', label: 'Full groom', qty: 1, price: 95 },
      { id: 'l2', label: 'De-shed treatment', qty: 1, price: 25 },
      { id: 'l3', label: 'Nail trim', qty: 1, price: 20 },
    ],
    stage: 'invoiced', createdAt: daysAgo(21), sentAt: daysAgo(21), openedAt: daysAgo(20), acceptedAt: daysAgo(20),
    invoicedAt: daysAgo(18), dueOn: dayOn(-4),
    chasers: [{
      id: 'c1', at: daysAgo(0.2), status: 'waiting',
      body: 'Hi Ben, a friendly nudge on invoice #1032 for $140. Reply here if anything looks off. Thanks, Bright Paws',
    }],
  },
  {
    id: 'q1033', number: 1033, customerName: 'Tom Okafor', customerId: 'cu4',
    spoken: 'Bath for Tom’s two huskies',
    items: [{ id: 'l1', label: 'Bath and brush', qty: 2, price: 60 }],
    stage: 'invoiced', createdAt: daysAgo(14), sentAt: daysAgo(14), openedAt: daysAgo(14), acceptedAt: daysAgo(13),
    invoicedAt: daysAgo(12), dueOn: dayOn(2),
    chasers: [],
  },
  {
    id: 'q1034', number: 1034, customerName: 'Priya Nair', customerId: 'cu8',
    spoken: 'Full groom and teeth for Priya’s Luna',
    items: [
      { id: 'l1', label: 'Full groom', qty: 1, price: 95 },
      { id: 'l2', label: 'Teeth brushing', qty: 1, price: 15 },
    ],
    stage: 'accepted', createdAt: daysAgo(3), sentAt: daysAgo(3), openedAt: daysAgo(3), acceptedAt: daysAgo(1),
    chasers: [],
  },
];
