// The shape of everything the portal keeps. Until sign-in and a database exist (Step 64.10) it all
// lives in the browser (lib/portal/store.tsx), seeded with an invented demo business.
import type { Txt } from './lang';

export type IconName =
  | 'home' | 'chat' | 'user' | 'shield' | 'plug' | 'pause' | 'play' | 'check' | 'x' | 'plus'
  | 'arrowRight' | 'arrowLeft' | 'chevronRight' | 'chevronDown' | 'sparkle' | 'lifebuoy' | 'bell'
  | 'mail' | 'message' | 'phone' | 'calendar' | 'star' | 'users' | 'search' | 'pen' | 'repeat'
  | 'dollar' | 'clock' | 'sun' | 'box' | 'lock' | 'card' | 'receipt' | 'grid' | 'store' | 'book'
  | 'inbox' | 'send' | 'alert' | 'signature' | 'undo' | 'copy' | 'gift' | 'map' | 'megaphone'
  | 'instagram' | 'globe' | 'trendUp' | 'hourglass' | 'key' | 'logout' | 'edit' | 'trash';

export type Goal = 'money' | 'time';
/** What they picked on "What do you want more of?"; 'both' is the small link under the two cards. */
export type GoalPick = Goal | 'both';

export type TaskId =
  | 'find-customers' | 'write-posts' | 'follow-ups' | 'reviews' | 'market' | 'missed-calls'
  | 'scheduling' | 'answer-messages' | 'invoices' | 'leads' | 'google-listing' | 'quotes'
  | 'no-shows' | 'newsletter' | 'social-dms' | 'spanish';

export type AccountId =
  | 'gmail' | 'outlook' | 'google-calendar' | 'iphone-texts' | 'square' | 'quickbooks'
  | 'spreadsheet' | 'instagram' | 'facebook' | 'google-business' | 'stripe' | 'shopify'
  | 'yelp' | 'website';

export type PlanId = 'jack' | 'jacques';
export type Cycle = 'monthly' | 'quarterly' | 'yearly';
export type CallsPerDay = 'none' | 'some' | 'busy' | 'packed';

export interface Onboarding {
  /** Index into the flow's card list; saved so they can stop and come back. */
  step: number;
  goal?: GoalPick;
  tasks: TaskId[];
  accounts: AccountId[];
  callsPerDay?: CallsPerDay;
  cycle: Cycle;
  /** 24h "HH:MM" for Jack's morning check-in. */
  morningAt: string;
  signedName?: string;
  signedAt?: string;
  done: boolean;
}

export type DraftKind = 'email' | 'text' | 'post' | 'review-reply' | 'follow-up' | 'dm';

export interface Draft {
  id: string;
  kind: DraftKind;
  /** Who it goes to, in plain words ("Maria Lopez" or "Your Instagram"). */
  to: string;
  channel: AccountId;
  subject?: string;
  body: string;
  /** One line on why Jack wrote it. */
  why: string;
  createdAt: string;
  status: 'waiting' | 'approved' | 'skipped';
  /** Cold outreach always needs an OK, whatever the level (plain-code rule, not Jack's choice). */
  cold?: boolean;
}

export type ActivityKind = 'sent' | 'drafted' | 'found' | 'booked' | 'replied' | 'paused' | 'system';

export interface Activity {
  id: string;
  at: string;
  kind: ActivityKind;
  text: Txt;
}

export interface ChatMessage {
  id: string;
  from: 'you' | 'jack';
  text: string;
  at: string;
}

export interface Connection {
  account: AccountId;
  status: 'todo' | 'connected' | 'revoked';
  /** What Jack may do there, as the client approved it on the company's own page. */
  scopes: string[];
  at?: string;
  /** The owner asked Keani to set this one up with them. */
  requestedAt?: string;
  /** Only Keani marks a real owner's account connected, after doing it with them. */
  byKeani?: boolean;
  /** The owner connected it themself on the account's own sign-in page, and the server holds the sign-in. */
  signedIn?: boolean;
}

export interface Freedom {
  id: string;
  label: string;
  detail: string;
  /** Level it unlocks at. Everyone starts at Level 1 (asks first). */
  level: 1 | 2 | 3;
  on: boolean;
}

export interface FreedomRequest {
  id: string;
  freedomId: string;
  signedName: string;
  signedAt: string;
  status: 'review' | 'testing' | 'live';
}

export interface HistoryEvent {
  id: string;
  at: string;
  who: 'you' | 'Keani' | 'Jack';
  text: Txt;
}

export interface ChecklistTask {
  id: string;
  title: string;
  detail: string;
  /** Keani assigns these from the admin view. */
  from: 'Keani';
  done: boolean;
  href?: string;
}

export interface SupportTicket {
  id: string;
  at: string;
  text: string;
  urgent: boolean;
  /** What Jack already did before Keani picks up. */
  actions: string[];
  status: 'open' | 'handled' | 'waiting-keani';
}

export type Trade = 'groomer' | 'cleaner' | 'landscaper' | 'handyman';

export interface PortalUser {
  firstName: string;
  business: string;
  email: string;
  /** Picks the sample text the portal shows; guessed from the business name when missing. */
  trade?: Trade;
  /** Their kind of work in their own words, from the sign-up picker (a KINDS label, "Just an idea for now", or typed). */
  kind?: string;
  /** Every kind of work they picked, first one first; `kind` keeps the first for older readers. */
  kinds?: string[];
  /** Founding client number, if they are one. */
  founding?: number;
  /** What they sell or do, in their own words; asked before "A day with Jack" plays. */
  sells?: string;
  /** What they call one of it (a pair, a plate, a job), singular. */
  oneCalled?: string;
  /** How customers usually reach them. */
  reachedBy?: ReachChannel;
  /** How a sale usually goes for them; picks which day with Jack plays. */
  shape?: SaleShape;
}

export type ReachChannel = 'text' | 'dms' | 'calls' | 'walkins';
export type SaleShape = 'job' | 'order' | 'item' | 'appointment';

export interface PortalState {
  version: 1;
  user: PortalUser | null;
  /** Signed out keeps everything saved, so signing back in with the same email picks up where they left off. */
  signedOut?: boolean;
  /** Set only on the sample business someone chose to open (?demo or the sample-desk button). */
  demo?: true;
  /** Set from an invite link; the founding gift crosses the real prices out to $0. */
  invite: 'founding-gift' | null;
  /** Set when someone without an invite finished sign-up and sent their plan to Keani; they get the sample desk meanwhile. */
  /** `user` is who they really are, kept apart from the sample desk's made-up owner so free tools still speak as them. */
  planRequest?: { at: string; contact: string; user: PortalUser | null };
  /** Saved work from the free tools. Each tool owns its shape in lib/portal/tools/. */
  freeTools?: {
    quotes?: import('./tools/quote').Quote[];
    /** Highest quote number ever handed out, so a deleted number is never reused. */
    quoteCounter?: number;
    quoteDraft?: import('./tools/quote').QuoteDraft;
    quoteItems?: import('./tools/quote').SavedItem[];
    /** The owner's number, so a customer opening a quote link can tap Yes to text it back. */
    quotePhone?: string;
    quoteLook?: import('./tools/quote').QuoteLook;
    reviewCard?: import('./tools/reviewCard').ReviewCard;
    idea?: import('./tools/idea').IdeaPlan;
    replies?: import('./replies').ReplyDraft;
  };
  onboarding: Onboarding;
  plan: { id: PlanId; cycle: Cycle; since: string } | null;
  /** When Keani approved the plan from the admin view. Until then a real owner's home says Keani is setting them up. */
  planApprovedAt?: string;
  paused: boolean;
  drafts: Draft[];
  activity: Activity[];
  chat: ChatMessage[];
  connections: Connection[];
  level: 1 | 2 | 3;
  freedoms: Freedom[];
  requests: FreedomRequest[];
  history: HistoryEvent[];
  checklist: ChecklistTask[];
  support: SupportTicket[];
  /** Jack's desk: the tools tab (Step 71). Older saved states get one filled in on load. */
  desk: Desk;
}

// ---- Jack's desk (Step 71) -------------------------------------------------------------------

export type SweepRange = '6m' | '1y' | '2y' | 'all';

/** Jack's first job: read every connected app (read-only) and pull out the business's people and money. */
export interface Sweep {
  status: 'never' | 'running' | 'review' | 'done';
  sources: AccountId[];
  range: SweepRange;
  ranAt?: string;
  found: { clients: number; regulars: number; quotes: number; unpaid: number; reviews: number };
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  /** Which apps this person showed up in. */
  sources: AccountId[];
  lastJob?: string;
  /** Their usual gap between jobs, if they repeat. */
  everyDays?: number;
  /** Typical price per job, dollars. */
  avgTicket?: number;
  totalSpent?: number;
  /** One line Jack learned ("prefers mornings", "has a gate code"). */
  note?: string;
  /** null = still waiting for the owner's swipe after a sweep. Only kept customers are used. */
  kept: boolean | null;
  /** Found by the real Gmail sweep: what the mail showed. The sample's people don't have this. */
  mailSeen?: { kind: 'quote' | 'regular' | 'customer'; days: number; lastAt: string; quoteSubject?: string };
}

export type LeadStatus = 'new' | 'called' | 'voicemail' | 'no-answer' | 'not-interested' | 'walkthrough' | 'booked' | 'won';

export interface Lead {
  id: string;
  name: string;
  business: string;
  phone: string;
  email?: string;
  distanceMi: number;
  /** Why they fit, one line. */
  why: string;
  /** Short business summary for the call. */
  summary: string;
  bestTime: string;
  callScript: string;
  emailLine: string;
  status: LeadStatus;
  statusAt?: string;
  note?: string;
  callBackOn?: string;
  /** Leads drip out a few each morning; hidden until this time. */
  releasedAt: string;
}

export interface LineItem {
  id: string;
  label: string;
  qty: number;
  price: number;
}

export type QuoteStage = 'draft' | 'sent' | 'opened' | 'accepted' | 'invoiced' | 'paid' | 'declined';

export interface Quote {
  id: string;
  number: number;
  customerName: string;
  customerId?: string;
  /** What the owner said or typed to start it. */
  spoken?: string;
  items: LineItem[];
  stage: QuoteStage;
  createdAt: string;
  sentAt?: string;
  openedAt?: string;
  acceptedAt?: string;
  invoicedAt?: string;
  dueOn?: string;
  paidAt?: string;
  /** Polite payment reminders; each waits for the owner's OK at Level 1. */
  chasers: { id: string; at: string; body: string; status: 'waiting' | 'sent' }[];
}

export interface Review {
  id: string;
  author: string;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  at: string;
  source: 'google-business' | 'yelp' | 'facebook';
  reply?: { body: string; status: 'waiting' | 'sent' };
}

export interface ReviewAsk {
  id: string;
  customerName: string;
  at: string;
  status: 'waiting' | 'sent' | 'reviewed';
}

export interface Post {
  id: string;
  /** Image URL (a demo image or an object URL from the owner's camera roll). */
  photo?: string;
  caption: string;
  channel: 'instagram' | 'facebook' | 'google-business';
  day: string;
  status: 'draft' | 'scheduled' | 'posted';
}

export interface MissedCall {
  id: string;
  from: string;
  number: string;
  at: string;
  textedBack: boolean;
  note?: string;
}

export interface Desk {
  sweep: Sweep;
  customers: Customer[];
  leads: Lead[];
  quotes: Quote[];
  reviews: Review[];
  reviewAsks: ReviewAsk[];
  posts: Post[];
  missedCalls: MissedCall[];
}
