// Invented demo business so the portal can be tapped through before real accounts exist.
// Public repo: nothing here is a real person or company.
import type { Freedom, Onboarding, PortalState } from './types';
import { demoDesk, emptyDesk } from './desk';

const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const FRESH_ONBOARDING: Onboarding = {
  step: 0,
  tasks: [],
  accounts: [],
  cycle: 'monthly',
  morningAt: '08:00',
  done: false,
};

export const FREEDOMS: Freedom[] = [
  { id: 'reply-faq', label: 'Answer the everyday questions', detail: 'Hours, prices, where you are. He replies on his own and tells you after.', level: 2, on: false },
  { id: 'confirm-appts', label: 'Confirm and remind appointments', detail: 'Day-before reminders and “see you tomorrow” texts go out without asking.', level: 2, on: false },
  { id: 'review-asks', label: 'Ask for reviews', detail: 'After a finished job, he sends the review ask himself.', level: 2, on: false },
  { id: 'follow-ups', label: 'Follow up on open quotes', detail: 'One friendly check-in after 3 days, sent on his own.', level: 3, on: false },
  { id: 'post-social', label: 'Post to social', detail: 'Posts go up on the schedule you set, no tap needed.', level: 3, on: false },
];

/** The sample business's email; only this owner sees Reset demo. */
export const DEMO_EMAIL = 'sam@brightpaws.example';

export function demoState(): PortalState {
  return {
    version: 1,
    user: { firstName: 'Sam', business: 'Bright Paws Mobile Grooming', email: DEMO_EMAIL, trade: 'groomer', founding: 1 },
    invite: null,
    onboarding: {
      ...FRESH_ONBOARDING,
      step: 6,
      goal: 'money',
      tasks: ['find-customers', 'follow-ups', 'reviews', 'missed-calls', 'scheduling'],
      accounts: ['gmail', 'google-calendar', 'square', 'instagram'],
      callsPerDay: 'none',
      cycle: 'yearly',
      morningAt: '07:30',
      signedName: 'Sam Rivera',
      signedAt: daysAgo(9),
      done: true,
    },
    plan: { id: 'jack', cycle: 'yearly', since: daysAgo(9) },
    paused: false,
    drafts: [
      {
        id: 'd1', kind: 'follow-up', to: 'Maria Lopez', channel: 'gmail', subject: 'Biscuit’s next groom',
        body: 'Hi Maria! It’s been about six weeks since Biscuit’s last groom. I have Thursday at 10am or Saturday at 2pm open on your street. Want me to hold one?',
        why: 'Biscuit is usually booked every 6 weeks and nothing is on the calendar yet.',
        createdAt: today(7, 31), status: 'waiting',
      },
      {
        id: 'd2', kind: 'review-reply', to: 'Your Google listing', channel: 'google-business',
        body: 'Thank you, Dev! Pepper was a star. See you both next month.',
        why: 'A new 5-star review came in last night.',
        createdAt: today(7, 34), status: 'waiting',
      },
      {
        id: 'd3', kind: 'email', to: 'Hayes Valley Dog Walkers', channel: 'gmail', subject: 'Grooming for your pups',
        body: 'Hi there, I run a mobile grooming van that comes to the curb. Your walkers’ clients might like a groom without the drive. Happy to offer them 10% off their first visit. Worth a chat?',
        why: 'Dog walkers nearby send a lot of repeat customers. This is a new contact, so it needs your OK.',
        createdAt: today(7, 40), status: 'waiting', cold: true,
      },
    ],
    activity: [
      { id: 'a1', at: today(7, 30), kind: 'system', text: 'Morning check-in sent: 3 drafts ready for you' },
      { id: 'a2', at: today(7, 12), kind: 'found', text: 'Found 6 dog walkers and daycares within 2 miles' },
      { id: 'a3', at: today(6, 55), kind: 'replied', text: 'Answered a text asking about your prices' },
      { id: 'a4', at: today(6, 40), kind: 'booked', text: 'Confirmed tomorrow’s 9am with Lena (Mochi)' },
      { id: 'a5', at: today(6, 2), kind: 'drafted', text: 'Drafted this week’s Instagram post' },
    ],
    chat: [
      { id: 'c1', from: 'jack', text: 'Morning, Sam. Three things need you today. The dog walker email is the big one: they could send you steady work.', at: today(7, 30) },
    ],
    connections: [
      { account: 'gmail', status: 'connected', scopes: ['Read new email', 'Save drafts for you to send'], at: daysAgo(8) },
      { account: 'google-calendar', status: 'connected', scopes: ['See your free time', 'Add appointments you approve'], at: daysAgo(8) },
      { account: 'square', status: 'todo', scopes: [] },
      { account: 'instagram', status: 'todo', scopes: [] },
    ],
    level: 1,
    freedoms: FREEDOMS,
    requests: [],
    history: [
      { id: 'h1', at: daysAgo(9), who: 'you', text: 'Signed the agreement' },
      { id: 'h2', at: daysAgo(8), who: 'you', text: 'Connected Gmail and Google Calendar' },
      { id: 'h3', at: daysAgo(7), who: 'Keani', text: 'Turned Jack on at Level 1: he asks before anything goes out' },
    ],
    checklist: [
      { id: 't1', title: 'Connect Square', detail: 'So Jack can see your bookings and remind no-shows.', from: 'Keani', done: false, href: '/portal/connect' },
      { id: 't2', title: 'Approve your morning time', detail: 'Jack checks in at 7:30am. Change it anytime.', from: 'Keani', done: false, href: '/portal/account' },
    ],
    support: [],
    desk: demoDesk(),
  };
}

/** A brand-new client right after sign-in: none of the demo business's drafts, history or connections. */
export function freshClient(email: string): PortalState {
  return {
    ...demoState(),
    user: { firstName: '', business: '', email },
    invite: null,
    onboarding: { ...FRESH_ONBOARDING },
    plan: null,
    paused: false,
    drafts: [],
    activity: [],
    chat: [],
    connections: [],
    level: 1,
    freedoms: FREEDOMS,
    requests: [],
    history: [],
    checklist: [],
    support: [],
    desk: emptyDesk(),
  };
}
