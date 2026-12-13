'use client';

// The road to a plan built for their exact idea: their own words, a plain form, then one paid call.
// Anyone not signed in with a confirmed email (or when the keys aren't set) keeps the written-in plan.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BotCheck, botCheckOn } from '@/components/portal/desk/BotCheck';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip } from '@/components/portal/ui';
import { auth, realSignIn } from '@/lib/portal/auth';
import { getLang, useLang } from '@/lib/portal/lang';
import {
  BUDGETS, HAVE_MAX, PITCH_MAX, PLACE_MAX, WEEK_HOURS, readBuilt,
  type Budget, type BuiltPlan, type IdeaContext, type WeekHours,
} from './builtPlan';
import s from './IdeaStarter.module.css';

/** 'signin': no confirmed email yet (or demo sign-in). 'off': the paid call isn't set up here. */
export type BuildAccess = 'checking' | 'ready' | 'signin' | 'off';

async function confirmedToken(): Promise<string | null> {
  const { data } = await auth().getSession();
  const session = data.session;
  return session?.user.email_confirmed_at ? session.access_token : null;
}

export function useBuildAccess(): BuildAccess {
  const [access, setAccess] = useState<BuildAccess>(realSignIn ? 'checking' : 'signin');
  useEffect(() => {
    if (!realSignIn) return;
    let live = true;
    confirmedToken()
      .then((token) => { if (live) setAccess(!token ? 'signin' : botCheckOn ? 'ready' : 'off'); })
      .catch(() => { if (live) setAccess('off'); });
    return () => { live = false; };
  }, []);
  return access;
}

export function PitchStep({ initial, onSave }: { initial: string; onSave: (pitch: string) => void }) {
  const { tx } = useLang();
  const [value, setValue] = useState(initial);
  const ready = value.trim() !== '';
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Idea starter · Free', 'Arranca tu idea · Gratis')}</span>
        <h1 className="p-title">{tx('What’s the idea?', '¿Cuál es la idea?')}</h1>
        <p className="p-body-2">{tx('Say it however it comes out. Messy is fine.', 'Dilo como te salga. No tiene que estar perfecto.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); if (ready) onSave(value.trim()); }}>
        <label className={s.field}>
          <span className={s.fieldLabel}>{tx('Your idea, your words', 'Tu idea, con tus palabras')}</span>
          <textarea
            className={`p-field ${s.pitch}`}
            value={value}
            placeholder={tx('Grooming dogs out of a van, going to people’s houses on weekends', 'Bañar perros en una camioneta, yendo a las casas los fines de semana')}
            maxLength={PITCH_MAX}
            rows={4}
            autoFocus
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <Button type="submit" block icon="arrowRight" disabled={!ready}>{tx('Next', 'Siguiente')}</Button>
      </form>
    </>
  );
}

const DEFAULT_CONTEXT: IdeaContext = { budget: 'under500', hours: '10', place: '', have: '', help: 'solo' };

export function ContextStep({ initial, onSave }: { initial?: IdeaContext; onSave: (context: IdeaContext) => void }) {
  const { tx } = useLang();
  const [form, setForm] = useState<IdeaContext>(initial ?? DEFAULT_CONTEXT);
  const set = <K extends keyof IdeaContext>(key: K, value: IdeaContext[K]) => setForm((f) => ({ ...f, [key]: value }));
  const budgetLabel: Record<Budget, string> = {
    zero: tx('$0', '$0'), under100: tx('Under $100', 'Menos de $100'), under500: '$100–500',
    under2000: '$500–2,000', more: tx('$2,000+', 'Más de $2,000'),
  };
  const hoursLabel = (h: WeekHours) => (h === '40' ? tx('Full time', 'Tiempo completo') : tx(`${h} hrs`, `${h} h`));
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Idea starter · Free', 'Arranca tu idea · Gratis')}</span>
        <h1 className="p-title-m">{tx('A little about you', 'Un poco sobre ti')}</h1>
        <p className="p-body-2">{tx('So the plan fits your money and your week.', 'Para que el plan vaya con tu dinero y tu semana.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
        <div className={s.field} role="group" aria-label={tx('Money to start with', 'Dinero para empezar')}>
          <span className={s.fieldLabel}>{tx('Money you can put in to start', 'Dinero que puedes poner para empezar')}</span>
          <span className={s.chips}>
            {BUDGETS.map((b) => <Chip key={b} picked={form.budget === b} onClick={() => set('budget', b)}>{budgetLabel[b]}</Chip>)}
          </span>
        </div>
        <div className={s.field} role="group" aria-label={tx('Hours a week', 'Horas por semana')}>
          <span className={s.fieldLabel}>{tx('Hours a week you can give it', 'Horas por semana que le puedes dar')}</span>
          <span className={s.chips}>
            {WEEK_HOURS.map((h) => <Chip key={h} picked={form.hours === h} onClick={() => set('hours', h)}>{hoursLabel(h)}</Chip>)}
          </span>
        </div>
        <label className={s.field}>
          <span className={s.fieldLabel}>{tx('Where you are', 'Dónde estás')}</span>
          <input
            className="p-field"
            value={form.place}
            placeholder={tx('City or area', 'Ciudad o zona')}
            maxLength={PLACE_MAX}
            autoComplete="address-level2"
            onChange={(e) => set('place', e.target.value)}
          />
        </label>
        <label className={s.field}>
          <span className={s.fieldLabel}>{tx('What you already have or know', 'Lo que ya tienes o sabes')}</span>
          <textarea
            className={`p-field ${s.pitch}`}
            value={form.have}
            placeholder={tx('A van, clippers, groomed my own dogs for years', 'Una camioneta, máquina de cortar, años bañando a mis perros')}
            maxLength={HAVE_MAX}
            rows={3}
            onChange={(e) => set('have', e.target.value)}
          />
        </label>
        <div className={s.field} role="group" aria-label={tx('Solo or with help', 'Solo o con ayuda')}>
          <span className={s.fieldLabel}>{tx('Doing it…', 'Lo vas a hacer…')}</span>
          <span className={s.chips}>
            <Chip picked={form.help === 'solo'} onClick={() => set('help', 'solo')}>{tx('On my own', 'Por mi cuenta')}</Chip>
            <Chip picked={form.help === 'help'} onClick={() => set('help', 'help')}>{tx('With some help', 'Con algo de ayuda')}</Chip>
          </span>
        </div>
        <Button type="submit" block icon="sparkle">{tx('Build my plan', 'Arma mi plan')}</Button>
      </form>
    </>
  );
}

export type BuildEnd = 'used' | 'signin' | 'off';

// Turnstile is usually invisible and quick; past this, the written-in plan takes over.
const BOT_CHECK_WAIT_MS = 25_000;
const BUILD_WAIT_MS = 70_000;

/** Waits for the bot check, makes the one call, and hands back the plan or why there isn't one. */
export function BuildStep({ pitch, context, onBuilt, onEnd }: {
  pitch: string; context: IdeaContext; onBuilt: (plan: BuiltPlan) => void; onEnd: (end: BuildEnd) => void;
}) {
  const { tx } = useLang();
  const started = useRef(false);
  const latest = useRef({ onBuilt, onEnd });
  useEffect(() => { latest.current = { onBuilt, onEnd }; });

  useEffect(() => {
    const wait = window.setTimeout(() => { if (!started.current) latest.current.onEnd('off'); }, BOT_CHECK_WAIT_MS);
    return () => window.clearTimeout(wait);
  }, []);

  const build = async (botToken: string) => {
    started.current = true;
    try {
      const token = await confirmedToken();
      if (!token) return latest.current.onEnd('signin');
      const res = await fetch('/api/idea', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-bot-check': botToken },
        body: JSON.stringify({ pitch, context, lang: getLang() }),
        signal: AbortSignal.timeout(BUILD_WAIT_MS),
      });
      const body = (await res.json()) as { ok: boolean; plan?: unknown; reason?: string };
      const plan = body.ok ? readBuilt(body.plan) : null;
      if (plan) return latest.current.onBuilt(plan);
      latest.current.onEnd(body.reason === 'used' ? 'used' : body.reason === 'signin' || body.reason === 'unverified' ? 'signin' : 'off');
    } catch {
      latest.current.onEnd('off');
    }
  };

  return (
    <div className={s.building} aria-live="polite">
      <span className={s.buildingIcon}><Icon name="sparkle" size={26} /></span>
      <h1 className="p-title-m">{tx('Building your plan…', 'Armando tu plan…')}</h1>
      <p className="p-body-2">{tx('Prices, your first ten customers and a launch checklist, made for your idea. About half a minute.', 'Precios, tus primeros diez clientes y una lista para abrir, hechos para tu idea. Más o menos medio minuto.')}</p>
      <BotCheck onToken={(t) => { if (t && !started.current) void build(t); }} />
    </div>
  );
}

/** The quiet way in for people who haven't signed in with their email yet. */
export function UnlockLine() {
  const { tx } = useLang();
  return (
    <Link href="/portal/sign-in" className={s.unlock}>
      <Icon name="mail" size={17} />
      <span>{tx('Unlock a plan built for your exact idea with your email', 'Desbloquea un plan hecho para tu idea exacta con tu correo')}</span>
      <Icon name="chevronRight" size={16} />
    </Link>
  );
}
