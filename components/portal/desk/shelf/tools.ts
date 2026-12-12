// Jack's brain plus his six tools: their names, where each leads, how its object faces the camera, its tile color, and what its badge counts.
import type { PortalState } from '@/lib/portal/types';

export type ToolId = 'brain' | 'leads' | 'boomerang' | 'reviews' | 'quotes' | 'posts' | 'money';

export interface ShelfTool {
  id: ToolId;
  /** Short name printed on the tile. */
  name: string;
  nameEs: string;
  /** Fuller name for screen readers. */
  label: string;
  labelEs: string;
  href: string;
  yawDeg: number;
  /** Tile gradient: light corner, deep corner, and the ink used on the back of the tile. */
  tint: [string, string, string];
}

// The brain gets its own card above the grid. The tools run in the order an owner uses them: the daily ones
// (calls, quotes), then the weekly ones, and the money tally last.
export const SHELF_TOOLS: ShelfTool[] = [
  { id: 'brain', name: 'Jack’s brain', nameEs: 'El cerebro de Jack', label: 'Jack’s brain', labelEs: 'El cerebro de Jack', href: '/portal/sweep', yawDeg: -16, tint: ['#ffc285', '#ff8a2a', '#3a1a00'] },
  { id: 'leads', name: 'Leads', nameEs: 'Clientes nuevos', label: 'Leads', labelEs: 'Clientes nuevos', href: '/portal/desk/leads', yawDeg: 8, tint: ['#c4e2ff', '#5aa2ff', '#04203f'] },
  { id: 'quotes', name: 'Quotes', nameEs: 'Cotizaciones', label: 'Quotes and invoices', labelEs: 'Cotizaciones y facturas', href: '/portal/desk/quotes', yawDeg: -16, tint: ['#fff8ec', '#efd5b0', '#3a2810'] },
  { id: 'boomerang', name: 'Regulars', nameEs: 'Clientes fijos', label: 'Regulars', labelEs: 'Clientes fijos', href: '/portal/desk/regulars', yawDeg: 165, tint: ['#c8f7dc', '#3fcf8a', '#03311b'] },
  { id: 'reviews', name: 'Reviews', nameEs: 'Reseñas', label: 'Reviews', labelEs: 'Reseñas', href: '/portal/desk/reviews', yawDeg: 12, tint: ['#fff1a8', '#ffc93c', '#3d2c00'] },
  { id: 'posts', name: 'Posts', nameEs: 'Publicaciones', label: 'Posts', labelEs: 'Publicaciones', href: '/portal/desk/posts', yawDeg: 12, tint: ['#ffd3e0', '#ff78a0', '#40071c'] },
  { id: 'money', name: 'Money', nameEs: 'Dinero', label: 'Money Jack brought in', labelEs: 'El dinero que Jack te ayudó a ganar', href: '/portal/desk/money', yawDeg: -10, tint: ['#ddd1ff', '#8d73ff', '#1c0f4a'] },
];

const DAY = 86_400_000;

/** Things waiting on the owner, per tool. Numbers only on screen. */
export function shelfBadges(state: PortalState, now = Date.now()): Partial<Record<ToolId, number>> {
  const { desk } = state;
  const startOfTomorrow = new Date(now);
  startOfTomorrow.setHours(24, 0, 0, 0);
  const leads = desk.leads.filter((l) => l.status === 'new' && Date.parse(l.releasedAt) <= now).length;
  const quotes = desk.quotes.filter((q) => q.chasers.some((c) => c.status === 'waiting')).length;
  const reviews = desk.reviews.filter((r) => r.reply?.status === 'waiting').length;
  const regulars = desk.customers.filter(
    (c) => c.kept === true && c.lastJob && c.everyDays && Date.parse(c.lastJob) + c.everyDays * DAY < startOfTomorrow.getTime(),
  ).length;
  return { leads, quotes, reviews, boomerang: regulars };
}
