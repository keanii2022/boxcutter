import type { AccountId, Goal, IconName, TaskId } from './types';

export interface TaskInfo {
  id: TaskId;
  label: string;
  line: string;
  icon: IconName;
  /** Which answer to "More money or more time?" puts it first. */
  goal: Goal;
}

// Built from the site's carousel and Jack's jobs (prototype/alley/jack/facts.js JOBS).
export const TASKS: TaskInfo[] = [
  { id: 'find-customers', label: 'Find customers', line: 'I go looking for people nearby who need what you do', icon: 'users', goal: 'money' },
  { id: 'follow-ups', label: 'Follow-ups', line: 'Checks back on quotes so work doesn’t go quiet', icon: 'repeat', goal: 'money' },
  { id: 'reviews', label: 'Reviews', line: 'Asks happy customers for a review', icon: 'star', goal: 'money' },
  { id: 'write-posts', label: 'Posts', line: 'Writes your posts in your voice', icon: 'pen', goal: 'money' },
  { id: 'leads', label: 'Reply fast', line: 'When someone reaches out, they hear back in minutes', icon: 'trendUp', goal: 'money' },
  { id: 'market', label: 'Know my market', line: 'Who your competitors are and what they charge', icon: 'search', goal: 'money' },
  { id: 'google-listing', label: 'Google listing', line: 'Keeps your hours, photos and replies fresh', icon: 'map', goal: 'money' },
  { id: 'quotes', label: 'Quotes', line: 'Turns a request into a clean quote', icon: 'receipt', goal: 'money' },
  { id: 'newsletter', label: 'Newsletter', line: 'A short monthly note to past customers', icon: 'megaphone', goal: 'money' },
  { id: 'missed-calls', label: 'Missed calls', line: 'Texts back anyone you couldn’t pick up for', icon: 'phone', goal: 'time' },
  { id: 'scheduling', label: 'Scheduling', line: 'Books, moves and confirms appointments', icon: 'calendar', goal: 'time' },
  { id: 'answer-messages', label: 'Texts & email', line: 'Answers the everyday questions for you', icon: 'message', goal: 'time' },
  { id: 'social-dms', label: 'DMs', line: 'Replies on Instagram and Facebook', icon: 'instagram', goal: 'time' },
  { id: 'invoices', label: 'Invoices', line: 'Sends them and nudges the late ones', icon: 'dollar', goal: 'time' },
  { id: 'no-shows', label: 'No-shows', line: 'Reminders the day before, rebooks the misses', icon: 'clock', goal: 'time' },
  { id: 'spanish', label: 'Spanish', line: 'Answers Spanish speakers in Spanish', icon: 'globe', goal: 'time' },
];

export interface AccountInfo {
  id: AccountId;
  label: string;
  icon: IconName;
  /** How it connects: the company's own sign-in, or a workaround (forwarding, export). */
  connect: 'oauth' | 'forwarding' | 'export';
  /** What Jack asks for on the company's own page, in plain words. */
  scopes: string[];
}

export const ACCOUNTS: AccountInfo[] = [
  { id: 'gmail', label: 'Gmail', icon: 'mail', connect: 'oauth', scopes: ['Read new email', 'Save drafts for you to send'] },
  { id: 'outlook', label: 'Outlook', icon: 'inbox', connect: 'oauth', scopes: ['Read new email', 'Save drafts for you to send'] },
  { id: 'google-calendar', label: 'Google Calendar', icon: 'calendar', connect: 'oauth', scopes: ['See your free time', 'Add appointments you approve'] },
  { id: 'iphone-texts', label: 'iPhone texts', icon: 'message', connect: 'forwarding', scopes: ['A business number that forwards to Jack'] },
  { id: 'square', label: 'Square', icon: 'store', connect: 'oauth', scopes: ['See appointments and customers', 'Send invoice reminders'] },
  { id: 'quickbooks', label: 'QuickBooks', icon: 'book', connect: 'oauth', scopes: ['See invoices', 'Draft reminders'] },
  { id: 'spreadsheet', label: 'A spreadsheet', icon: 'grid', connect: 'export', scopes: ['Read the sheet you share'] },
  { id: 'instagram', label: 'Instagram', icon: 'instagram', connect: 'oauth', scopes: ['Read DMs', 'Draft replies and posts'] },
  { id: 'facebook', label: 'Facebook', icon: 'users', connect: 'oauth', scopes: ['Read page messages', 'Draft replies and posts'] },
  { id: 'google-business', label: 'Google listing', icon: 'map', connect: 'oauth', scopes: ['Read reviews', 'Draft review replies'] },
  { id: 'stripe', label: 'Stripe', icon: 'card', connect: 'oauth', scopes: ['See payments', 'Draft invoice reminders'] },
  { id: 'shopify', label: 'Shopify', icon: 'store', connect: 'oauth', scopes: ['See orders', 'Draft customer replies'] },
  { id: 'yelp', label: 'Yelp', icon: 'star', connect: 'export', scopes: ['Review alerts by email'] },
  { id: 'website', label: 'My website', icon: 'globe', connect: 'forwarding', scopes: ['Contact form emails forward to Jack'] },
];

export const taskInfo = (id: TaskId) => TASKS.find((t) => t.id === id)!;
export const accountInfo = (id: AccountId) => ACCOUNTS.find((a) => a.id === id)!;

/** Tasks sorted so the ones matching their goal come first. */
export function tasksFor(goal?: Goal): TaskInfo[] {
  if (!goal) return TASKS;
  return [...TASKS.filter((t) => t.goal === goal), ...TASKS.filter((t) => t.goal !== goal)];
}
