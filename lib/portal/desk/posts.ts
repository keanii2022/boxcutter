// Demo data for the posts tool. Invented people for the invented demo business; public repo, nothing real.
import type { Post } from '../types';
import { tr } from '../lang';

/** Local calendar day as "YYYY-MM-DD" (toISOString would give the UTC day, wrong in the evening). */
export function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const dayFromToday = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dayKey(d);
};

/** Next given weekday (0 = Sunday) within the posts week strip (today .. +4), else the fallback offset. */
function nextWeekday(weekday: number, fallback: number) {
  const ahead = (weekday - new Date().getDay() + 7) % 7;
  return dayFromToday(ahead >= 1 && ahead <= 4 ? ahead : fallback);
}

/**
 * One post going to several channels is stored as one Post per channel sharing an id prefix
 * ("group~channel"), since a Post only has one channel.
 */
export const postGroupId = (post: Post) => post.id.split('~')[0];

export function demoPosts(): Post[] {
  const van = tr(
    'Fresh van, same gentle grooms. Rolling through Noe Valley and Bernal all week. Your driveway, our spa.',
    'Van nueva, el mismo trato suave. Toda la semana por Noe Valley y Bernal. Tu entrada, nuestro spa.',
  );
  const spa = tr(
    'Spa day for the weekend crew. Warm bath, blueberry facial, nails done, zero car rides. A few spots left.',
    'Día de spa para el fin de semana. Baño tibio, facial de arándano, uñas listas y cero viajes en carro. Quedan pocos lugares.',
  );
  return [
    { id: 'dp1~instagram', photo: 'demo:van', channel: 'instagram', day: dayFromToday(-2), status: 'posted', caption: van },
    { id: 'dp1~facebook', photo: 'demo:van', channel: 'facebook', day: dayFromToday(-2), status: 'posted', caption: van },
    {
      id: 'dp2~google-business', photo: 'demo:split', channel: 'google-business', day: dayFromToday(-1), status: 'posted',
      caption: tr(
        'Before and after for Biscuit. Three months of tangles, one calm afternoon. He strutted back inside.',
        'El antes y después de Biscuit. Tres meses de nudos, una tarde tranquila. Entró a la casa modelando.',
      ),
    },
    {
      id: 'dp3~instagram', photo: 'demo:dog', channel: 'instagram', day: nextWeekday(5, 3), status: 'scheduled',
      caption: tr(
        'Friday fluff report: Olive got the full groom and a bandana. Book your pup’s weekend glow-up, link in bio.',
        'Reporte esponjoso del viernes: Olive tuvo su baño completo y una bandana. Reserva el cambio de look de tu perrito, link en la bio.',
      ),
    },
    { id: 'dp4~instagram', photo: 'demo:spa', channel: 'instagram', day: nextWeekday(0, 4), status: 'draft', caption: spa },
    { id: 'dp4~facebook', photo: 'demo:spa', channel: 'facebook', day: nextWeekday(0, 4), status: 'draft', caption: spa },
  ];
}
