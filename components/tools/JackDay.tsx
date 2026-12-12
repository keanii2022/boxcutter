'use client';

// A day with Jack that plays itself once it scrolls into view: the same jobs as the free tools, done for the owner.
import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/lib/portal/lang';
import s from './JackDay.module.css';

const STEP_MS = 1500;
const HOLD_MS = 4200;

/** visit and person come in already in the screen's language. */
export function JackDay({ business, visit, person }: { business: string; visit: string; person: string }) {
  const { tx } = useLang();
  const beats = [
    { time: '7:58 AM', who: 'in', text: tx(`Hi! Any openings Thursday for a ${visit}?`, '¡Hola! ¿Tienes espacio el jueves?') },
    { time: '7:58 AM', who: 'jack', text: tx('Morning! Thursday at 10 or 2 works. Want me to hold one for you?', '¡Buenos días! El jueves a las 10 o a las 2. ¿Te aparto uno?') },
    { time: '11:40 AM', who: 'event', text: tx(`Quote Q-0007 sent to a new ${person}`, `Cotización Q-0007 enviada a un ${person} nuevo`) },
    { time: '2:15 PM', who: 'event', text: tx('Followed up on Tuesday’s quote. They said yes.', 'Le dio seguimiento a la cotización del martes. Dijeron que sí.') },
    {
      time: '6:05 PM',
      who: 'jack',
      text: business
        ? tx(`Thanks again for having ${business} today! Would you leave a quick review? Honest feedback really helps.`, `¡Gracias otra vez por elegir ${business} hoy! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.`)
        : tx('Thanks again for having us today! Would you leave a quick review? Honest feedback really helps.', '¡Gracias otra vez por venir hoy! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.'),
    },
  ] as const;

  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [inView, setInView] = useState(false);
  // Only ever renders in the browser: the tools provider shows a blank frame on the server.
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (still) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [still]);

  useEffect(() => {
    if (!inView) return;
    const done = shown >= beats.length;
    const t = setTimeout(() => setShown(done ? 0 : shown + 1), done ? HOLD_MS : shown === 0 ? 400 : STEP_MS);
    return () => clearTimeout(t);
  }, [inView, shown, beats.length]);

  return (
    <div ref={ref} className={s.day} aria-label={tx('A day with Jack', 'Un día con Jack')}>
      <p className={s.head}><span className={s.dot} />{tx('Jack · today', 'Jack · hoy')}</p>
      <ol className={s.list}>
        {beats.map((beat, i) => (
          <li key={i} className={s.beat} data-who={beat.who} data-on={still || i < shown ? '' : undefined}>
            <span className={s.time}>{beat.time}</span>
            <span className={s.text}>{beat.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
