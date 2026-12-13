'use client';

// The saved plan built for their idea, each section in its own spot. Reads only what's saved: no calls.
import { Icon } from '@/components/portal/Icon';
import { Button, haptic } from '@/components/portal/ui';
import { useLang } from '@/lib/portal/lang';
import { money } from '@/lib/portal/tools/idea';
import type { BuiltPlan } from './builtPlan';
import s from './IdeaStarter.module.css';

export function BuiltPlanView({ plan, done, onToggle, onCopy, onTrack }: {
  plan: BuiltPlan; done: number[]; onToggle: (i: number) => void; onCopy: (text: string) => void; onTrack: () => void;
}) {
  const { tx } = useLang();
  const spendTotal = plan.spend.items.reduce((sum, i) => sum + i.cost, 0);
  const doneCount = plan.checklist.filter((_, i) => done.includes(i)).length;

  return (
    <div className={s.built}>
      <p className={s.summary}>{plan.summary}</p>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('What to charge', 'Cuánto cobrar')}</h2></div>
        <div className={s.card}>
          <span className={s.cardLabel}>{tx('Start at', 'Empieza con')}</span>
          <span className={s.bigPrice}>{money(plan.charge.price)}<small> / {plan.charge.per}</small></span>
          <p className={s.why}>{plan.charge.why}</p>
          <dl className={s.math}>
            {plan.charge.options.map((o, i) => (
              <div key={i}><dt><strong>{o.name}</strong> · {o.includes}</dt><dd>{money(o.price)}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {plan.spend.items.length > 0 && (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">{tx('What to spend first', 'En qué gastar primero')}</h2></div>
          <div className={s.week}>
            <dl className={s.math}>
              {plan.spend.items.map((item, i) => <div key={i}><dt>{item.item}</dt><dd>{money(item.cost)}</dd></div>)}
              <div className={s.mathRound}><dt>{tx('Total', 'Total')}</dt><dd>{money(spendTotal)}</dd></div>
            </dl>
            {plan.spend.note && <p className="p-small">{plan.spend.note}</p>}
          </div>
        </section>
      )}

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('First ten customers', 'Primeros diez clientes')}</h2></div>
        <ol className={s.leads}>
          {plan.customers.map((c, i) => (
            <li key={i}>
              <span className={s.leadNum}>{i + 1}</span>
              <span className={s.checkMain}>
                <span className={s.checkTitle}>{c.who}</span>
                <span className={s.checkLine}>{c.how}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className={s.outs}>
          <Button variant="ghost" small icon="users" onClick={onTrack}>{tx('Keep track of who you ask', 'Lleva la cuenta de a quién preguntas')}</Button>
        </div>
      </section>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('What to say', 'Qué decir')}</h2></div>
        <div className={s.card}>
          <p className={s.sayText}>{plan.message}</p>
        </div>
        <div className={s.actions}>
          <Button block icon="copy" onClick={() => onCopy(plan.message)}>{tx('Copy', 'Copiar')}</Button>
          <a className="p-btn p-btn--secondary" href={`sms:?&body=${encodeURIComponent(plan.message)}`} onClick={() => haptic()}>
            <Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}
          </a>
        </div>
      </section>

      <section className="p-section">
        <div className="p-section-head">
          <h2 className="p-section-title">{tx('Launch checklist', 'Lista para abrir')}</h2>
          <span className={s.tally}>{tx(`${doneCount} of ${plan.checklist.length}`, `${doneCount} de ${plan.checklist.length}`)}</span>
        </div>
        <ul className={s.checks}>
          {plan.checklist.map((c, i) => {
            const on = done.includes(i);
            return (
              <li key={i} className={s.check} data-done={on ? '' : undefined}>
                <button type="button" role="checkbox" aria-checked={on} className={s.checkHit} onClick={() => { haptic(); onToggle(i); }}>
                  <span className={s.box}>{on && <Icon name="check" size={16} />}</span>
                  <span className={s.checkMain}>
                    <span className={s.checkTitle}>{c.title}</span>
                    <span className={s.checkLine}>{c.detail}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('Your first month', 'Tu primer mes')}</h2></div>
        <ol className={s.weeks}>
          {plan.month.map((focus, i) => (
            <li key={i}><span className={s.cardLabel}>{tx(`Week ${i + 1}`, `Semana ${i + 1}`)}</span>{focus}</li>
          ))}
        </ol>
      </section>

      {plan.watch.length > 0 && (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">{tx('Watch out for', 'Ten cuidado con')}</h2></div>
          <ul className={s.notes}>
            {plan.watch.map((w, i) => <li key={i}><Icon name="alert" size={15} />{w}</li>)}
          </ul>
        </section>
      )}

      {plan.assumed.length > 0 && (
        <p className={`p-small ${s.hint}`}>
          {tx('We guessed a few things you didn’t say: ', 'Supusimos algunas cosas que no dijiste: ')}{plan.assumed.join(' · ')}
        </p>
      )}
    </div>
  );
}
