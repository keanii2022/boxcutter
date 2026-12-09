// Jack's scripted stand-in until the real chat is wired to the portal (no API calls in this version).
// It reads the portal state and answers in his voice: short, warm, plain, "I".
import { newId, nowIso } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import { wordsFor } from '@/lib/portal/trades';
import type { Draft, DraftKind, PortalState } from '@/lib/portal/types';

/** What Jack just offered, so the next tap or "yes" knows what it's agreeing to. */
export type Pending =
  | { kind: 'add-post'; body: string }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | null;

export type Effect =
  | { kind: 'add-draft'; draft: Draft }
  | { kind: 'set-paused'; paused: boolean };

export interface JackReply {
  text: string;
  pending: Pending;
  effect?: Effect;
}

export const DAILY_LIMIT = 40;

export const CHIP = {
  waiting: 'What’s waiting for me?',
  week: 'How did this week go?',
  post: 'Write a post for this week',
  pause: 'Pause everything',
  resume: 'Resume',
  addPost: 'Add to Needs you',
  notNow: 'Not now',
  yesPause: 'Yes, pause',
  yesResume: 'Yes, resume',
  never: 'Never mind',
} as const;

export function quickReplies(state: PortalState, pending: Pending): string[] {
  if (pending?.kind === 'add-post') return [CHIP.addPost, CHIP.notNow];
  if (pending?.kind === 'pause') return [CHIP.yesPause, CHIP.never];
  if (pending?.kind === 'resume') return [CHIP.yesResume, CHIP.never];
  const waiting = state.drafts.some((d) => d.status === 'waiting');
  return [
    state.paused ? CHIP.resume : waiting ? CHIP.waiting : CHIP.week,
    waiting ? CHIP.week : CHIP.post,
    waiting ? CHIP.post : CHIP.waiting,
    state.paused ? CHIP.waiting : CHIP.pause,
  ].filter((chip, i, all) => all.indexOf(chip) === i);
}

const KIND_NAMES: Record<DraftKind, [string, string]> = {
  email: ['email', 'emails'],
  text: ['text', 'texts'],
  post: ['post', 'posts'],
  'review-reply': ['review reply', 'review replies'],
  'follow-up': ['follow-up', 'follow-ups'],
  dm: ['DM', 'DMs'],
};

const YES = /^(yes|yeah|yep|yup|sure|ok(ay)?|do it|please|go ahead|sounds good|add it|yes,? pause|yes,? resume|add to needs you)\b/i;
const NO = /^(no|nope|nah|never ?mind|not now|cancel|skip|don'?t)\b/i;

const has = (text: string, pattern: RegExp) => pattern.test(text);

function list(items: string[]) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function plural(n: number, [one, many]: [string, string]) {
  return `${n} ${n === 1 ? one : many}`;
}

function waitingReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  if (waiting.length === 0) return { text: 'Nothing’s waiting on you right now. I’ll ping you the moment something needs a look.', pending: null };
  const counts = new Map<DraftKind, number>();
  waiting.forEach((d) => counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1));
  const kinds = list([...counts].map(([kind, n]) => plural(n, KIND_NAMES[kind])));
  const names = list(waiting.slice(0, 3).map((d) => d.to.replace(/^Your /, 'your ')));
  const cold = waiting.find((d) => d.cold);
  const nudge = cold ? ` The one to ${cold.to} is a new contact, so it can’t go without you.` : '';
  return {
    text: `${waiting.length} ${waiting.length === 1 ? 'thing is' : 'things are'} waiting: ${kinds}. They’re for ${names}.${nudge} They’re all in Needs you on Home.`,
    pending: null,
  };
}

function todayReply(state: PortalState): JackReply {
  const today = new Date().toDateString();
  const done = state.activity.filter((a) => new Date(a.at).toDateString() === today && a.kind !== 'system' && a.kind !== 'paused');
  if (done.length === 0) return { text: 'Quiet day so far. I’m keeping an eye on your inbox and texts.', pending: null };
  const lines = done.slice(0, 3).map((a) => a.text.charAt(0).toLowerCase() + a.text.slice(1));
  return { text: `Today I ${list(lines)}.${done.length > 3 ? ` Plus ${done.length - 3} more on Home.` : ''}`, pending: null };
}

function weekReply(state: PortalState): JackReply {
  const weekAgo = Date.now() - 7 * 86_400_000;
  const week = state.activity.filter((a) => new Date(a.at).getTime() > weekAgo);
  const count = (kind: string) => week.filter((a) => a.kind === kind).length;
  const sent = state.drafts.filter((d) => d.status === 'approved').length + count('sent');
  const parts = [
    count('found') && 'found new people to reach',
    count('booked') && `confirmed ${plural(count('booked'), ['appointment', 'appointments'])}`,
    count('replied') && `answered ${plural(count('replied'), ['message', 'messages'])}`,
    count('drafted') && `drafted ${plural(count('drafted'), ['thing', 'things'])} for you`,
    sent && `sent ${plural(sent, ['thing', 'things'])} you okayed`,
  ].filter(Boolean) as string[];
  if (parts.length === 0) return { text: 'Still early in the week. Give me a few days and I’ll have a proper rundown.', pending: null };
  const cold = state.drafts.find((d) => d.status === 'waiting' && d.cold);
  const next = cold ? ` The note to ${cold.to} is the one I’d push on next.` : '';
  return { text: `Good week. I ${list(parts)}.${next}`, pending: null };
}

function postReply(state: PortalState): JackReply {
  const posts = wordsFor(state.user).chatPosts;
  const body = posts[state.chat.length % posts.length];
  const pausedNote = state.paused ? ' I’m paused, so nothing goes out until you resume.' : '';
  return {
    text: `Here’s one for Instagram:\n\n“${body}”\n\nWant me to put it in Needs you so you can okay it?${pausedNote}`,
    pending: { kind: 'add-post', body },
  };
}

function planReply(state: PortalState): JackReply {
  if (!state.plan) return { text: 'You’re not on a plan yet. Keani can walk you through Jack and Jacques. Want me to ask Keani to reach out?', pending: null };
  const founding = Boolean(state.user?.founding);
  const plan = planPrice(state.plan.id, { founding });
  const cycle = cyclePrice(plan.monthly, state.plan.cycle);
  const every = { 1: 'a month', 3: 'a quarter', 12: 'a year' }[cycle.months];
  const per = cycle.months === 1 ? `${money(cycle.charge)} a month` : `${money(cycle.charge)} ${every}, about ${money(cycle.perMonth)} a month`;
  const upsell = plan.phone
    ? 'That includes me picking up your phone line.'
    : `If you want me answering calls too, that’s Jacques at ${money(planPrice('jacques', { founding }).monthly)} a month. Keani can switch you over.`;
  return { text: `You’re on ${plan.name}, ${plan.role}, billed ${cycle.label.toLowerCase()}: ${per}. ${upsell}`, pending: null };
}

function confirm(pending: NonNullable<Pending>, state: PortalState): JackReply {
  if (pending.kind === 'add-post') {
    const draft: Draft = {
      id: newId(), kind: 'post', to: 'Your Instagram', channel: 'instagram', body: pending.body,
      why: 'You asked for this week’s post in chat.', createdAt: nowIso(), status: 'waiting',
    };
    return { text: 'Done. It’s in Needs you on Home. Tap OK there and I’ll post it.', pending: null, effect: { kind: 'add-draft', draft } };
  }
  if (pending.kind === 'pause') {
    if (state.paused) return { text: 'I’m already paused. Nothing goes out until you say so.', pending: null };
    return { text: 'Paused. Nothing goes out until you resume. I’ll keep notes so we can pick up where we left off.', pending: null, effect: { kind: 'set-paused', paused: true } };
  }
  if (!state.paused) return { text: 'I’m already working. All good.', pending: null };
  return { text: 'Back on it. I’ll start with what’s waiting.', pending: null, effect: { kind: 'set-paused', paused: false } };
}

// Questions about one of the desk tools get pointed at that tool instead of a shrug.
const TOOL_ASKS: { match: RegExp; reply: string }[] = [
  { match: /regulars?|due back|rebook|went quiet/, reply: 'That’s Regulars on your Desk. I’ve got the nudges drafted there: tap one, read it, send it.' },
  { match: /\bquotes?\b|estimate|invoice|owes? me|unpaid/, reply: 'Quotes on your Desk has it. Say the job out loud and I’ll write it up, then chase it until it’s paid.' },
  { match: /\bleads?\b|new customers?|find (me )?(customers|clients|work)|who (to|should i) call/, reply: 'Leads on your Desk. Today’s calls are at the top, with what to say.' },
  { match: /\breviews?\b|rating|stars?\b/, reply: 'Reviews on your Desk. Happy customers to ask are lined up, and replies are drafted for your OK.' },
];

export function jackReply(input: string, state: PortalState, pending: Pending): JackReply {
  const reply = answer(input, state, pending);
  // Never say the exact same thing twice in a row; it reads like a broken bot.
  const lastJack = [...state.chat].reverse().find((m) => m.from === 'jack');
  if (lastJack?.text === reply.text && !reply.effect) {
    return { ...reply, text: `Still here, ${state.user?.firstName ?? 'friend'}. I can tell you what’s waiting, how the week went, or write a post.` };
  }
  return reply;
}

function answer(input: string, state: PortalState, pending: Pending): JackReply {
  const text = input.trim().toLowerCase();
  const name = state.user?.firstName ?? 'there';

  if (pending && has(text, YES)) return confirm(pending, state);
  if (pending && has(text, NO)) {
    return { text: pending.kind === 'add-post' ? 'No problem. Ask any time you want another one.' : 'Got it, I’ll keep going.', pending: null };
  }

  if (has(text, /\bresume\b|un ?pause|start (again|back)|keep going|turn (it|you) back on/)) {
    if (!state.paused) return { text: 'I’m already working. Want to see what’s waiting?', pending: null };
    return { text: 'Want me to pick back up? Drafts will start coming through again, still waiting for your OK.', pending: { kind: 'resume' } };
  }
  if (has(text, /\b(pause|stop|hold off|freeze)\b/)) {
    if (state.paused) return { text: 'I’m already paused. Tap Resume when you’re ready.', pending: null };
    return { text: 'Want me to pause everything? Nothing goes out and I stop drafting until you resume.', pending: { kind: 'pause' } };
  }
  if (has(text, /keani|human|real person|talk to (someone|somebody)|call me/)) {
    return { text: 'I’ll pass it to Keani, who answers in business hours, usually same day. If it’s an emergency, tap the help button up top.', pending: null };
  }
  if (has(text, /waiting|needs? (me|you)|approve|to do|anything for me|drafts?\b/)) return waitingReply(state);
  const tool = TOOL_ASKS.find((t) => has(text, t.match));
  if (tool) return { text: tool.reply, pending: null };
  if (has(text, /\b(post|instagram|caption|social)\b/)) return postReply(state);
  if (has(text, /week|how.*(going|doing)|update|progress|results/)) return weekReply(state);
  if (has(text, /today|what did you do|so far|been up to/)) return todayReply(state);
  if (has(text, /price|pricing|plan|cost|pay|bill|charge|upgrade|jacques|cancel/)) return planReply(state);
  if (has(text, /^(hi|hey|hello|yo|morning|good (morning|afternoon|evening))\b/)) {
    return { text: `Hey ${name}. Want the quick rundown of what’s waiting?`, pending: null };
  }
  if (has(text, /thank|thanks|thx|appreciate|nice|great|perfect|awesome/)) return { text: 'Anytime. I’ll keep things moving.', pending: null };

  return { text: `That one’s outside my lane. I’m best with ${state.user?.business ?? 'your business'}: customers, drafts, posts and your week.`, pending: null };
}

/** Longer replies "type" longer, within a range that still feels quick. */
export const typingMs = (reply: string) => Math.min(1400, Math.max(600, 500 + reply.length * 5));
