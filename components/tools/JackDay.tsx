'use client';

// A day with Jack that plays itself once it scrolls into view: the same jobs as the free tools, done for the owner.
import { useEffect, useRef, useState } from 'react';
import s from './JackDay.module.css';

const STEP_MS = 1500;
const HOLD_MS = 4200;

export function JackDay({ business, visit, person }: { business: string; visit: string; person: string }) {
  const beats = [
    { time: '7:58 AM', who: 'in', text: `Hi! Any openings Thursday for a ${visit}?` },
    { time: '7:58 AM', who: 'jack', text: `Morning! Thursday at 10 or 2 works. Want me to hold one for you?` },
    { time: '11:40 AM', who: 'event', text: `Quote Q-0007 sent to a new ${person}` },
    { time: '2:15 PM', who: 'event', text: `Followed up on Tuesday’s quote. They said yes.` },
    { time: '6:05 PM', who: 'jack', text: `Thanks again for having ${business || 'us'} today! Would you leave a quick review? Honest feedback really helps.` },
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
    <div ref={ref} className={s.day} aria-label="A day with Jack">
      <p className={s.head}><span className={s.dot} />Jack · today</p>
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
