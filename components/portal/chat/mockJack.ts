// Jack's scripted stand-in until the real chat is wired to the portal (no API calls in this version).
// It reads the portal state and answers in his voice: short, warm, plain, "I".
import { newId, nowIso } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import { wordsFor } from '@/lib/portal/trades';
import type { Draft, DraftKind, PortalState } from '@/lib/portal/types';

/** What Jack just offered, so the next tap or "yes" knows what it's agreeing to. */
export type Pending =
  | { kind: 'add-post'; body: string; channel: 'instagram' | 'facebook' }
  | { kind: 'write-post' }
  | { kind: 'rundown' }
  | { kind: 'ask-keani' }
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
  if (pending?.kind === 'rundown') return ['Yes, show me', CHIP.notNow];
  if (pending?.kind === 'ask-keani') return ['Yes, ask Keani', CHIP.notNow];
  if (pending?.kind === 'write-post') return ['Yes, write one', CHIP.notNow];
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

const YES = /^(yes|yeah|yep|yup|sure|ok(ay)?|do it|please|go ahead|sounds good|add it|post it|send it|yes,? pause|yes,? resume|add to needs you)\b/i;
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
  if (done.length === 0) {
    const watching = state.connections.some((c) => c.status === 'connected');
    return { text: watching ? 'Quiet day so far. I’m keeping an eye on your inbox and texts.' : 'Quiet day so far. Once you connect your inbox and texts, I’ll start working through them.', pending: null };
  }
  const lines = done.slice(0, 3).map((a) => a.text.charAt(0).toLowerCase() + a.text.slice(1));
  return { text: `Today I ${list(lines)}.${done.length > 3 ? ` Plus ${done.length - 3} more on Home.` : ''}`, pending: null };
}

const DONE_KINDS = new Set(['found', 'booked', 'replied', 'drafted', 'sent']);

function thisWeek(state: PortalState) {
  const weekAgo = Date.now() - 7 * 86_400_000;
  return state.activity.filter((a) => new Date(a.at).getTime() > weekAgo);
}

function weekReply(state: PortalState): JackReply {
  const week = thisWeek(state);
  const count = (kind: string) => week.filter((a) => a.kind === kind).length;
  // Every send (okayed draft, rebook text, review ask) already logs a 'sent' activity, so drafts aren't counted again.
  const sent = count('sent');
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

/** The actual items behind the weekly rundown, for "what was done?" follow-ups. */
function detailReply(state: PortalState): JackReply {
  const done = thisWeek(state).filter((a) => DONE_KINDS.has(a.kind));
  if (done.length === 0) return { text: 'Nothing logged this week yet. Once I start sending and booking, every item shows up here and on Home.', pending: null };
  const shown = done.slice(0, 5).map((a) => `• ${a.text.replace(/\.$/, '')}`);
  const more = done.length > shown.length ? `\n\nPlus ${done.length - shown.length} more on Home, newest first.` : '\n\nThe full list is on Home, newest first.';
  return { text: `Here’s what I did this week:\n\n${shown.join('\n')}${more}`, pending: null };
}

function postReply(state: PortalState, channel: 'instagram' | 'facebook' = 'instagram'): JackReply {
  const posts = wordsFor(state.user).chatPosts;
  const body = posts[state.chat.length % posts.length];
  const pausedNote = state.paused ? ' I’m paused, so nothing goes out until you resume.' : '';
  return {
    text: `Here’s one for ${channel === 'facebook' ? 'Facebook' : 'Instagram'}:\n\n“${body}”\n\nWant me to put it in Needs you so you can okay it?${pausedNote}`,
    pending: { kind: 'add-post', body, channel },
  };
}

/** "Did you post it?" checks the latest post instead of writing a new one. */
function postStatusReply(state: PortalState): JackReply {
  const post = state.drafts.find((d) => d.kind === 'post' && d.status !== 'skipped');
  if (post?.status === 'waiting') return { text: 'Not yet. It’s in Needs you on Home. Tap OK there and it goes out.', pending: null };
  if (post?.status === 'approved') return { text: state.paused ? 'You okayed it, but I’m paused, so it goes out when you resume.' : 'Yes, it went out after you okayed it.', pending: null };
  return { text: 'Nothing’s waiting to post. Want me to write one?', pending: { kind: 'write-post' } };
}

/** Appointments Jack confirmed, for "did Lena confirm?" or "what's on my schedule?". */
function bookedReply(state: PortalState): JackReply {
  const booked = state.activity.filter((a) => a.kind === 'booked').slice(0, 3);
  if (booked.length === 0) return { text: 'Nothing booked through me yet. Your calendar is still the source of truth; I confirm new ones as they come in.', pending: null };
  return { text: `Here’s what I’ve confirmed:\n\n${booked.map((a) => `• ${a.text.replace(/\.$/, '')}`).join('\n')}\n\nYour calendar has the full day.`, pending: null };
}

/** "Send it" from chat: sending only happens from Needs you, so say where. */
function sendItReply(state: PortalState): JackReply {
  if (state.drafts.some((d) => d.status === 'waiting')) return { text: 'Tap OK on it in Needs you on Home and it goes out. I don’t send from chat, so nothing slips out by accident.', pending: null };
  return postStatusReply(state);
}

/** "Why?" / "Who?" after hearing what's waiting. */
function whoReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  const cold = waiting.find((d) => d.cold);
  if (cold) return { text: `The note to ${cold.to} is to someone new, so it can’t go out until you OK it. It’s in Needs you on Home with my reason on it.`, pending: null };
  if (waiting.length) return { text: `They’re for ${list(waiting.slice(0, 3).map((d) => d.to.replace(/^Your /, 'your ')))}. Each card in Needs you says why I wrote it.`, pending: null };
  return HELP;
}

function nextReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  if (!waiting.length) return { text: 'Nothing needs you right now. If you want, connect another app in Account so I have more to work with.', pending: null };
  const cold = waiting.find((d) => d.cold);
  return { text: `Start with Needs you on Home: ${waiting.length} ${waiting.length === 1 ? 'thing' : 'things'} to OK.${cold ? ` The note to ${cold.to} matters most.` : ''}`, pending: null };
}

const HELP: JackReply = {
  text: 'I can tell you what’s waiting, walk you through your week, write a post or pause everything. Leads, Quotes, Regulars, Reviews and Money live on your Desk.',
  pending: null,
};

function planReply(state: PortalState): JackReply {
  if (!state.plan) return { text: 'You’re not on a plan yet. Keani can walk you through Jack and Jacques. Want me to ask Keani to reach out?', pending: { kind: 'ask-keani' } };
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
  if (pending.kind === 'rundown') return waitingReply(state);
  if (pending.kind === 'write-post') return postReply(state);
  if (pending.kind === 'ask-keani') return { text: 'Done. Keani will reach out, usually the same business day.', pending: null };
  if (pending.kind === 'add-post') {
    const draft: Draft = {
      id: newId(), kind: 'post', to: pending.channel === 'facebook' ? 'Your Facebook' : 'Your Instagram', channel: pending.channel, body: pending.body,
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
  { match: /regulars?|due back|rebook|went quiet|come back|coming back|been back|lapsed/, reply: 'That’s Regulars on your Desk. When someone’s due back, I draft the nudge there: tap it, read it, send it.' },
  { match: /\b(paid|pay me|outstanding|revenue|income|earn(ed)?|money (did|have) i)\b|how much (money )?(did|have) i (make|made)|made this (week|month)/, reply: 'Money on your Desk has it: who’s paid, who still owes you, and what’s coming in.' },
  { match: /\bquotes?\b|estimate|invoice|owes? me|unpaid/, reply: 'Quotes on your Desk has it. Say the job out loud and I’ll write it up, then chase it until it’s paid.' },
  { match: /\bleads?\b|new customers?|find (me )?(customers|clients|work)|who (to|should i) call/, reply: 'Leads on your Desk. That’s where I line up people to call, with what to say.' },
  { match: /\breviews?\b|rating|stars?\b/, reply: 'Reviews on your Desk. I line up happy customers to ask, and draft replies for your OK.' },
];

export function jackReply(input: string, state: PortalState, pending: Pending): JackReply {
  const reply = answer(input, state, pending);
  // Never say the exact same thing twice in a row; it reads like a broken bot.
  const lastJack = [...state.chat].reverse().find((m) => m.from === 'jack');
  if (lastJack?.text === reply.text && !reply.effect) {
    // A repeated offer keeps its chips, so the words must stay an offer too.
    if (reply.pending) return { ...reply, text: `Just checking. ${reply.text}` };
    if (reply.text === FALLBACK) return { ...reply, text: HELP.text };
    if (reply.text.startsWith('Fair.')) return { ...reply, text: 'Heard. Tap the help button up top and Keani sees it today.' };
    if (reply.text === HELP.text) return { ...reply, text: `Still here, ${state.user?.firstName || 'friend'}. Try one of the buttons below, or ask for Keani.` };
    // A real answer asked for twice is still the answer; just don't make it look like a glitch.
    return { ...reply, text: `Same as a minute ago: ${reply.text}` };
  }
  return reply;
}

const FALLBACK = 'Not sure I followed. I can walk you through the week, tell you what’s waiting, or write a post.';
const NO_SENDING = /\b(don'?t|do not|dont|stop|no more|quit|never)\b.*\b(post|send|text|repl|email|messag|dm|contact)|without (asking|checking|my ok)/;
const CANCEL = /\b(cancel|unsubscribe|end)\b.*\b(service|subscription|plan|account|this|boxcutter|jack)\b|^i want to cancel|^cancel( it)?$|stop paying/;
const POST_STATUS = /\b(did|have|has) (you|it|that)\b.*\b(post|go out|went out|sen[dt])|^(post|send) it\b|is it (posted|live|up)|when (will|does|do) (it|that|they) (go|post|send)/;
const CANT_DO = /\b(call (them|him|her|back|[a-z]+ back)|phone (them|him|her)|send \$|\$\d+ to|pay (my|the|him|her|them)|transfer|venmo|zelle|reschedule|move (her|him|them|[a-z]+) to|book (a|an|the|her|him|them)|text (my|her|him|them|\w+)( \w+)? (that|to say|saying)|delete my (data|account))\b/;
const PRICE_CHANGE = /\b(change|raise|lower|update|set|bump|up) (my |the |our )?(price|rate)s?\b|\bnew (price|rate)s?\b/;
const REVISE = /shorter|longer|another|different|try again|something (about|else|for)|redo|rewrite|more fun|less/;
const isPostOffer = (text?: string) => !!text && /^Here’s one for (Instagram|Facebook)/.test(text);
const BOT = /\bare you (a |an )?(bot|robot|ai|a\.i\.|real|human|person)\b|^(bot|ai|robot)\??$/;
const RUDE = /useless|\bsuck|stupid|\bdumb\b|\bhate\b|terrible|\bwtf\b|garbage|trash|worst|annoying/;
const OTHER_PERIOD = /last week|previous week|this month|last month|compare|last year|this year/;
const DETAIL = /\b(more|context|details?|specifics?|elaborate|explain|break (it|that) down|like what|such as|which ones?|what exactly)\b|what (was|got|did you get) (done|sent)|what did you send|who did you/;
const PLAN = /price|pricing|\bplan\b|cost|owe you|pay(ing)? (you|for)|\bbill|charge|upgrade|jacques|subscription|worth it/;
const isRundown = (text?: string) => !!text && /^(Good week|Today I|Still early)/.test(text);

function answer(input: string, state: PortalState, pending: Pending): JackReply {
  const text = input.trim().toLowerCase();
  const name = state.user?.firstName || 'there';
  const lastJack = [...state.chat].reverse().find((m) => m.from === 'jack')?.text;

  if (pending && has(text, YES)) return confirm(pending, state);
  if (has(text, CANCEL)) {
    return { text: 'I’ll pass that to Keani, who’ll sort it out with you, usually the same business day. Want me to pause everything in the meantime?', pending: state.paused ? null : { kind: 'pause' } };
  }
  if (has(text, NO_SENDING)) {
    return { text: `Nothing goes out without your OK. Every text, post and reply waits in Needs you.${state.paused ? ' And I’m paused right now.' : ' Want me to pause everything too?'}`, pending: state.paused ? null : { kind: 'pause' } };
  }
  // Only short replies count as a plain no; "don't send anything to anyone" is its own request.
  if (pending && has(text, NO) && text.split(/\s+/).length <= 3) {
    return { text: pending.kind === 'add-post' ? 'No problem. Ask any time you want another one.' : 'Got it, I’ll keep going.', pending: null };
  }

  if (has(text, /\bresume\b|un ?pause|start (again|back)|keep going|turn (it|you) back on/)) {
    if (!state.paused) return { text: 'I’m already working. Want to see what’s waiting?', pending: { kind: 'rundown' } };
    return { text: 'Want me to pick back up? Drafts will start coming through again, still waiting for your OK.', pending: { kind: 'resume' } };
  }
  if (has(text, /\b(pause|stop|hold off|freeze)\b/)) {
    if (state.paused) return { text: 'I’m already paused. Tap Resume when you’re ready.', pending: null };
    return { text: 'Want me to pause everything? Nothing goes out and I stop drafting until you resume.', pending: { kind: 'pause' } };
  }
  if (has(text, BOT)) return { text: 'I’m Jack, your part-timer. I handle the texts, email and DMs, and Keani, a real person, checks in on my work. Want Keani to reach out?', pending: { kind: 'ask-keani' } };
  if (has(text, /keani|human|real person|talk to (someone|somebody)|call me/)) {
    return { text: 'I’ll pass it to Keani, who answers in business hours, usually same day. If it’s an emergency, tap the help button up top.', pending: null };
  }
  if (has(text, /\b(connect|link|hook up)\b|add (my )?(gmail|calendar|instagram|facebook|quickbooks|square|account)/)) {
    return { text: 'Go to Account, then Connected accounts, and tap the app to sign in. I can only read what you connect. Nothing gets sent from it without your OK.', pending: null };
  }
  if (has(text, PRICE_CHANGE)) return { text: 'Your prices are yours to set. Tell Keani the new ones and I’ll use them in every quote from then on. Want me to pass it along?', pending: { kind: 'ask-keani' } };
  if (isPostOffer(lastJack) && has(text, REVISE)) return postReply(state, lastJack?.includes('Facebook') ? 'facebook' : 'instagram');
  if (has(text, CANT_DO)) return { text: 'That one I can’t do from here yet. Want me to pass it to Keani?', pending: { kind: 'ask-keani' } };
  if (has(text, POST_STATUS)) return postStatusReply(state);
  if (has(text, /\b(send|post) (it|them|that|those)\b/)) return sendItReply(state);
  if (has(text, /^(why|who|which ones?|who'?s that|who is (that|it)|who are they|for who)\??$/)) return whoReply(state);
  if (has(text, /\bconfirm(ed)?\b|appointments?|schedule|booked|bookings?|calendar|tomorrow/)) return bookedReply(state);
  if (has(text, /waiting|needs? (me|you)|approve|to do|anything for me|drafts?\b/)) return waitingReply(state);
  if (has(text, /owe you/)) return planReply(state);
  const tool = TOOL_ASKS.find((t) => has(text, t.match));
  if (tool) return { text: tool.reply, pending: null };
  if (has(text, /\b(post|instagram|facebook|caption|social)\b/)) return postReply(state, /facebook/.test(text) ? 'facebook' : 'instagram');
  if (has(text, DETAIL) && !has(text, PLAN)) {
    if (/^(Here’s what I did|That’s the whole list|That’s everything)/.test(lastJack ?? '')) {
      return { text: 'That’s everything so far this week. Want to hear what’s waiting instead?', pending: { kind: 'rundown' } };
    }
    return detailReply(state);
  }
  if (has(text, OTHER_PERIOD)) return { ...weekReply(state), text: `I only look back a week for now. ${weekReply(state).text}` };
  if (has(text, /week|how.*(going|doing)|update|progress|results/)) return weekReply(state);
  if (has(text, /today|what did you do|so far|been up to/)) return todayReply(state);
  if (has(text, PLAN)) return planReply(state);
  if (has(text, /^(help|\?+)$|what (can|do) you do|how does (this|it) work|what are you for|necesito ayuda|ayuda/)) return HELP;
  if (has(text, /your name|who are you/)) return { text: `I’m Jack, the part-timer for ${state.user?.business || 'your business'}.`, pending: null };
  if (has(text, /what should i do|where do i start|what now|what next|what do i do/)) return nextReply(state);
  if (has(text, /\b(safe|secure|privacy|private)\b|who can see/)) return { text: 'Only you and Keani see this. I read the apps you connect but never change them, and nothing goes out without your OK.', pending: null };
  if (has(text, /notification/)) return { text: 'Account, then Notifications. You pick what pings you and when.', pending: null };
  if (has(text, /^(hola|buenos|buenas)\b/)) return { text: `Hola, ${name}. I mostly speak English for now. Want the quick rundown of what’s waiting?`, pending: { kind: 'rundown' } };
  if (has(text, /^(hi|hey|hello|yo|sup|morning|good (morning|afternoon|evening))\b/)) {
    if (!state.drafts.some((d) => d.status === 'waiting')) return { text: `Hey ${name}. Nothing needs you right now. Ask how the week’s going, or for a post.`, pending: null };
    return { text: `Hey ${name}. Want the quick rundown of what’s waiting?`, pending: { kind: 'rundown' } };
  }
  if (has(text, /gracias/)) return { text: 'De nada. I’ll keep things moving.', pending: null };
  if (has(text, /thank|thanks|thx|ty\b|appreciate|nice|great|perfect|awesome|🙏|❤️|🔥/)) return { text: 'Anytime. I’ll keep things moving.', pending: null };
  if (has(text, RUDE)) return { text: 'Fair. Tell me what’s off and I’ll pass it to Keani so it gets fixed.', pending: null };
  if (has(text, /^(ok|okay|k|kk|cool|got it|alright|bet|word|lol|haha|👍|👌)/)) return { text: 'Cool. I’ll keep things moving.', pending: null };
  if (has(text, YES)) return { text: 'Happy to. Tap one of the buttons below and I’ll take it from there.', pending: null };
  if (has(text, NO)) return { text: 'No worries. I’m here if you need anything.', pending: null };

  // Right after a rundown, an unclear follow-up is almost always "tell me more".
  if (isRundown(lastJack)) return detailReply(state);
  return { text: FALLBACK, pending: null };
}

/** Longer replies "type" longer, within a range that still feels quick. */
export const typingMs = (reply: string) => Math.min(1400, Math.max(600, 500 + reply.length * 5));
