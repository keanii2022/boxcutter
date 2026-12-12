// What Jack helped bring in: worked out from desk state where the data exists, topped up with a demo baseline.
import { quoteTotal } from '@/components/portal/desk/quotes/quoteMath';
import { rhythms } from '@/components/portal/desk/regulars/regularsLogic';
import { typicalTicket } from '@/lib/portal/desk/quotes';
import { tradeOf } from '@/lib/portal/trades';
import type { PortalState } from '@/lib/portal/types';
import { tr } from '@/lib/portal/lang';

const DAY = 86_400_000;
/** The total covers the last 30 days, so the number never resets to $0 on the 1st. */
export const WINDOW_DAYS = 30;


/**
 * DEMO ONLY. The demo business "has been using Jack" for a while, so it carries the month's history from before
 * the few quotes, leads and review asks seeded in lib/portal/desk. Real accounts get zeros here and only count
 * what's in their own state. Rebookings have no record in state yet (no booking field), so they come only from here.
 */
const DEMO_BASELINE = {
  paid: { count: 11, amount: 1085 },
  rebooked: { count: 7, amount: 780 },
  leadsWon: 4,
  reviews: 2,
  previousWindow: 1960,
};
const NO_BASELINE = { paid: { count: 0, amount: 0 }, rebooked: { count: 0, amount: 0 }, leadsWon: 0, reviews: 0, previousWindow: 0 };

/** The seeded demo business uses the reserved .example domain; real sign-ups never do. */
const isDemo = (state: PortalState) => !!state.user?.email.endsWith('@brightpaws.example');

const within = (iso: string | undefined, fromDays: number, toDays: number, now: number) => {
  if (!iso) return false;
  const age = (now - Date.parse(iso)) / DAY;
  return age >= fromDays && age < toDays;
};

export interface MoneySource {
  id: 'paid' | 'rebooked' | 'leads' | 'reviews';
  title: string;
  sub: string;
  amount: number | null;
  href: string;
}

export interface MoneySummary {
  total: number;
  previous: number;
  sources: MoneySource[];
  owed: { count: number; amount: number };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function moneySummary(state: PortalState, now = Date.now()): MoneySummary {
  const base = isDemo(state) ? DEMO_BASELINE : NO_BASELINE;
  const { quotes, leads, reviewAsks } = state.desk;

  const paidNow = quotes.filter((q) => q.stage === 'paid' && within(q.paidAt, 0, WINDOW_DAYS, now));
  const paidBefore = quotes.filter((q) => q.stage === 'paid' && within(q.paidAt, WINDOW_DAYS, WINDOW_DAYS * 2, now));
  const paidCount = base.paid.count + paidNow.length;
  const paidAmount = base.paid.amount + paidNow.reduce((sum, q) => sum + quoteTotal(q.items), 0);

  const won = base.leadsWon + leads.filter((l) => (l.status === 'won' || l.status === 'booked') && (!l.statusAt || within(l.statusAt, 0, WINDOW_DAYS, now))).length;
  const reviews = base.reviews + reviewAsks.filter((a) => a.status === 'reviewed' && within(a.at, 0, WINDOW_DAYS, now)).length;
  const unpaid = quotes.filter((q) => q.stage === 'invoiced');

  const sources: MoneySource[] = [
    {
      id: 'paid', title: tr('Paid invoices', 'Facturas pagadas'),
      sub: tr(`${plural(paidCount, 'job', 'jobs')} paid`, plural(paidCount, 'trabajo pagado', 'trabajos pagados')),
      amount: paidAmount, href: '/portal/desk/quotes',
    },
    {
      id: 'rebooked', title: tr('Regulars rebooked', 'Clientes fijos que volvieron'),
      sub: tr(`${plural(base.rebooked.count, 'regular', 'regulars')} came back`, `${plural(base.rebooked.count, 'cliente fijo volvió', 'clientes fijos volvieron')} a reservar`),
      amount: base.rebooked.amount, href: '/portal/desk/regulars',
    },
    {
      id: 'leads', title: tr('New customers', 'Clientes nuevos'),
      sub: tr(`${plural(won, 'lead', 'leads')} said yes`, plural(won, 'cliente nuevo dijo que sí', 'clientes nuevos dijeron que sí')),
      amount: won * typicalTicket(tradeOf(state.user)), href: '/portal/desk/leads',
    },
    {
      id: 'reviews', title: tr('Reviews', 'Reseñas'),
      sub: tr(`${plural(reviews, 'ask', 'asks')} turned into reviews`, `${plural(reviews, 'pedido se convirtió', 'pedidos se convirtieron')} en reseña`),
      amount: null, href: '/portal/desk/reviews',
    },
  ];

  return {
    total: sources.reduce((sum, s) => sum + (s.amount ?? 0), 0),
    previous: base.previousWindow + paidBefore.reduce((sum, q) => sum + quoteTotal(q.items), 0),
    sources,
    owed: { count: unpaid.length, amount: unpaid.reduce((sum, q) => sum + quoteTotal(q.items), 0) },
  };
}

/** The three tiny numbers on Home's scoreboard. */
export function todayStats(state: PortalState, now = new Date()) {
  const today = now.toDateString();
  const callsToday = state.desk.leads.filter((l) => {
    const released = new Date(l.releasedAt);
    return l.status === 'new' && released.toDateString() === today && released.getTime() <= now.getTime();
  }).length;
  return {
    callsToday,
    unpaid: state.desk.quotes.filter((q) => q.stage === 'invoiced').length,
    regularsDue: rhythms(state).due.filter((r) => !r.textedAt).length,
  };
}

/** How full the jar looks: the bigger of this month and last month fills it to about 80%, leaving room to grow. */
export const jarLevel = (total: number, previous: number) => (total > 0 ? total / (Math.max(total, previous) * 1.22) : 0);
