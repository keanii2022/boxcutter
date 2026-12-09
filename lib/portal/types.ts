// The shape of everything the portal keeps. Until sign-in and a database exist (Step 64.10) it all
// lives in the browser (lib/portal/store.tsx), seeded with an invented demo business.

export type IconName =
  | 'home' | 'chat' | 'user' | 'shield' | 'plug' | 'pause' | 'play' | 'check' | 'x' | 'plus'
  | 'arrowRight' | 'arrowLeft' | 'chevronRight' | 'chevronDown' | 'sparkle' | 'lifebuoy' | 'bell'
  | 'mail' | 'message' | 'phone' | 'calendar' | 'star' | 'users' | 'search' | 'pen' | 'repeat'
  | 'dollar' | 'clock' | 'sun' | 'box' | 'lock' | 'card' | 'receipt' | 'grid' | 'store' | 'book'
  | 'inbox' | 'send' | 'alert' | 'signature' | 'undo' | 'copy' | 'gift' | 'map' | 'megaphone'
  | 'instagram' | 'globe' | 'trendUp' | 'hourglass' | 'key' | 'logout' | 'edit' | 'trash';

export type Goal = 'money' | 'time';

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
  goal?: Goal;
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
  text: string;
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
  text: string;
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

export interface PortalUser {
  firstName: string;
  business: string;
  email: string;
  /** Founding client number, if they are one. */
  founding?: number;
}

export interface PortalState {
  version: 1;
  user: PortalUser | null;
  /** Set from an invite link; the founding gift crosses the real prices out to $0. */
  invite: 'founding-gift' | null;
  onboarding: Onboarding;
  plan: { id: PlanId; cycle: Cycle; since: string } | null;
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
}
