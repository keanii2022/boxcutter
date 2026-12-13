// What a tile shows when it's flipped over (double-tap): one big number and one line, in Jack's voice.
import type { PortalState } from '@/lib/portal/types';
import { money } from '@/lib/portal/pricing';
import { moneySummary } from '../money/moneyLogic';
import { groupPosts, dayWord } from '../posts/postLogic';
import { quoteTotal } from '../quotes/quoteMath';
import { rhythms, firstName } from '../regulars/regularsLogic';
import { averageRating } from '../reviews/reviewsLogic';
import { tr } from '@/lib/portal/lang';
import type { ToolId } from './tools';

export interface TileBack {
  big: string;
  line: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function tileBacks(state: PortalState, now = Date.now()): Record<ToolId, TileBack> {
  const { desk } = state;
  const { sweep } = desk;

  const brain: TileBack =
    sweep.status === 'never'
      ? { big: tr('Start', 'Empieza'), line: tr('Let me read your accounts.', 'Déjame leer tus cuentas.') }
      : sweep.status === 'review' || sweep.status === 'running'
        ? { big: String(sweep.found.clients), line: tr('clients found. Tap to pick who I keep.', 'clientes encontrados. Toca para elegir a quién guardo.') }
        : { big: String(desk.customers.filter((c) => c.kept).length), line: tr('customers on your list.', 'clientes en tu lista.') };

  const fresh = desk.leads.filter((l) => l.status === 'new' && Date.parse(l.releasedAt) <= now);
  const leads: TileBack = fresh.length
    ? {
      big: String(fresh.length),
      line: tr(`to call. First up: ${fresh[0].business}, ${fresh[0].distanceMi} mi.`, `por llamar. Primero: ${fresh[0].business}, a ${fresh[0].distanceMi} mi.`),
    }
    : { big: '0', line: tr('New ones land in the morning.', 'Los nuevos llegan en la mañana.') };

  const { due } = rhythms(state);
  const boomerang: TileBack = due.length
    ? {
      big: String(due.length),
      line: tr(
        `regulars due back. Text ${firstName(due[0].customer.name)} first.`,
        `${due.length === 1 ? 'cliente fijo por volver' : 'clientes fijos por volver'}. Escríbele primero a ${firstName(due[0].customer.name)}.`,
      ),
    }
    : { big: '0', line: tr('No regulars due back yet.', 'Todavía no le toca volver a ningún cliente fijo.') };

  const waitingReplies = desk.reviews.filter((r) => r.reply?.status === 'waiting').length;
  const reviews: TileBack = desk.reviews.length
    ? {
      big: `${averageRating(desk.reviews).toFixed(1)}★`,
      line: waitingReplies
        ? tr(`${plural(waitingReplies, 'reply', 'replies')} ready for your OK.`, `${plural(waitingReplies, 'respuesta lista', 'respuestas listas')} para tu OK.`)
        : tr(`average from ${plural(desk.reviews.length, 'review', 'reviews')}.`, `promedio de ${plural(desk.reviews.length, 'reseña', 'reseñas')}.`),
    }
    : { big: '0', line: tr('I’ll ask happy customers for one.', 'Les pediré una a los clientes contentos.') };

  const open = desk.quotes.filter((q) => ['sent', 'opened', 'accepted', 'invoiced'].includes(q.stage));
  const quotes: TileBack = open.length
    ? {
      big: money(open.reduce((sum, q) => sum + quoteTotal(q.items), 0)),
      line: tr(`riding on ${plural(open.length, 'open quote', 'open quotes')}.`, `en juego en ${plural(open.length, 'cotización abierta', 'cotizaciones abiertas')}.`),
    }
    : { big: '0', line: tr('Say a job out loud and I’ll write it up.', 'Dime un trabajo en voz alta y lo escribo.') };

  const next = groupPosts(desk.posts)
    .filter((p) => p.status === 'scheduled')
    .sort((a, b) => a.day.localeCompare(b.day))[0];
  const posts: TileBack = next
    ? { big: dayWord(next.day).replace(/^./, (c) => c.toUpperCase()), line: tr('is the next post going up.', 'sale la próxima publicación.') }
    : { big: '0', line: tr('Send me a photo and I’ll post it.', 'Mándame una foto y la publico.') };

  const sum = moneySummary(state, now);
  const moneyBack: TileBack = { big: money(sum.total), line: tr('came in from my work, last 30 days.', 'entró por mi trabajo, últimos 30 días.') };

  return { brain, leads, boomerang, reviews, quotes, posts, money: moneyBack };
}
