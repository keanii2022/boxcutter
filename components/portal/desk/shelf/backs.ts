// What a tile shows when it's flipped over (double-tap): one big number and one line, in Jack's voice.
import type { PortalState } from '@/lib/portal/types';
import { money } from '@/lib/portal/pricing';
import { moneySummary } from '../money/moneyLogic';
import { groupPosts, dayWord } from '../posts/postLogic';
import { quoteTotal } from '../quotes/quoteMath';
import { rhythms, firstName } from '../regulars/regularsLogic';
import { averageRating } from '../reviews/reviewsLogic';
import type { ToolId } from './tools';

export interface TileBack {
  big: string;
  line: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function tileBacks(state: PortalState, now = Date.now()): Record<ToolId, TileBack> {
  const { desk } = state;
  const { sweep } = desk;

  const brain: TileBack =
    sweep.status === 'never'
      ? { big: 'Start', line: 'Let me read your accounts.' }
      : sweep.status === 'review' || sweep.status === 'running'
        ? { big: String(sweep.found.clients), line: 'clients found. Tap to pick who I keep.' }
        : { big: String(desk.customers.filter((c) => c.kept).length), line: 'customers on your list.' };

  const fresh = desk.leads.filter((l) => l.status === 'new' && Date.parse(l.releasedAt) <= now);
  const leads: TileBack = fresh.length
    ? { big: String(fresh.length), line: `to call. First up: ${fresh[0].business}, ${fresh[0].distanceMi} mi.` }
    : { big: '0', line: 'New ones land in the morning.' };

  const { due } = rhythms(state);
  const boomerang: TileBack = due.length
    ? { big: String(due.length), line: `regulars due back. Text ${firstName(due[0].customer.name)} first.` }
    : { big: '0', line: 'No regulars due back yet.' };

  const waitingReplies = desk.reviews.filter((r) => r.reply?.status === 'waiting').length;
  const reviews: TileBack = desk.reviews.length
    ? { big: `${averageRating(desk.reviews).toFixed(1)}★`, line: waitingReplies ? `${plural(waitingReplies, 'reply', 'replies')} ready for your OK.` : `average from ${plural(desk.reviews.length, 'review')}.` }
    : { big: '0', line: 'I’ll ask happy customers for one.' };

  const open = desk.quotes.filter((q) => ['sent', 'opened', 'accepted', 'invoiced'].includes(q.stage));
  const quotes: TileBack = open.length
    ? { big: money(open.reduce((sum, q) => sum + quoteTotal(q.items), 0)), line: `riding on ${plural(open.length, 'open quote')}.` }
    : { big: '0', line: 'Say a job out loud and I’ll write it up.' };

  const next = groupPosts(desk.posts)
    .filter((p) => p.status === 'scheduled')
    .sort((a, b) => a.day.localeCompare(b.day))[0];
  const posts: TileBack = next
    ? { big: dayWord(next.day).replace(/^\w/, (c) => c.toUpperCase()), line: 'is the next post going up.' }
    : { big: '0', line: 'Send me a photo and I’ll post it.' };

  const sum = moneySummary(state, now);
  const moneyBack: TileBack = { big: money(sum.total), line: 'came in from my work, last 30 days.' };

  return { brain, leads, boomerang, reviews, quotes, posts, money: moneyBack };
}
