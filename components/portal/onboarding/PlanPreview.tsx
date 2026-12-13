'use client';

import { useState } from 'react';
import type { StepProps } from './steps';
import type { CallsPerDay, Cycle } from '@/lib/portal/types';
import { accountInfo, taskInfo } from '@/lib/portal/catalog';
import { cyclePrice, money, planFor, planPrice } from '@/lib/portal/pricing';
import { FOUNDING } from '../../../prototype/alley/jack/facts.js';
import { Button, Chip, PageHeader, Section, haptic } from '../ui';
import { Icon } from '../Icon';
import { Money } from './plan-money';
import { levels } from '@/lib/portal/levels';
import { localeOf, tr, useLang } from '@/lib/portal/lang';
import styles from './PlanPreview.module.css';

const MORNING_TIMES = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00'];

const callOptions = (): { id: CallsPerDay; label: string; line: string }[] => [
  { id: 'none', label: tr('No calls', 'Sin llamadas'), line: tr('Jack: texts, email and DMs', 'Jack: textos, correo y mensajes directos') },
  { id: 'some', label: tr('Up to 15 a day', 'Hasta 15 al día'), line: tr('Jacques picks up', 'Jacques contesta') },
  { id: 'packed', label: tr('More than 15', 'Más de 15'), line: tr('Priced with you', 'El precio lo vemos contigo') },
];

const CYCLES: Cycle[] = ['monthly', 'quarterly', 'yearly'];

const timeText = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`;
};

const yearFromToday = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toLocaleDateString(localeOf(), { month: 'short', day: 'numeric', year: 'numeric' });
};

export function PlanPreview({ ob, set, next, gift }: StepProps) {
  // 'busy' was its own choice once and cost the same as 'some', so older saved answers show as 'some'.
  const calls = ob.callsPerDay === 'busy' ? 'some' : ob.callsPerDay ?? 'none';
  const planId = planFor(calls);
  const quote = planId === 'quote';
  const plan = planPrice(quote ? 'jacques' : planId);
  const cycle: Cycle = gift ? 'yearly' : ob.cycle;
  const price = cyclePrice(plan.monthly, cycle);
  const founding = planPrice('jacques', { founding: true });
  const [levelsOpen, setLevelsOpen] = useState(false);
  const { tx } = useLang();
  const allLevels = levels();

  return (
    <div>
      <PageHeader eyebrow={tx('Your plan', 'Tu plan')} title={tx('Here’s the plan', 'Este es el plan')} sub={tx('Look it over. You can change any of it later.', 'Revísalo. Puedes cambiar cualquier cosa después.')} />

      <Section title={tx(`${plan.name}’s job list`, `Lo que hace ${plan.name}`)}>
        {ob.tasks.length ? (
          <ul className="p-list">
            {ob.tasks.map((id) => {
              const t = taskInfo(id);
              return (
                <li key={id} className="p-row">
                  <span className="p-row-icon"><Icon name={t.icon} size={19} /></span>
                  <span className="p-row-main"><span className="p-row-title">{t.label}</span></span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.quiet}>{tx('Nothing picked yet. Keani will suggest a few to start.', 'Nada elegido todavía. Keani te sugiere algunas para empezar.')}</p>
        )}
      </Section>

      <Section title={tx('How he works', 'Cómo trabaja')}>
        <div className={styles.note}>
          <span className={styles.noteIcon}><Icon name="shield" size={22} /></span>
          <div>
            <p className={styles.noteTitle}>{tx('He starts out asking first.', 'Empieza preguntando primero.')}</p>
            <p className={styles.noteSub}>{tx('You OK every email, post and reply. He gets more freedom only when you say so.', 'Tú das el OK a cada correo, publicación y respuesta. Solo tiene más libertad cuando tú lo dices.')}</p>
            <button
              type="button"
              className={styles.levelsToggle}
              aria-expanded={levelsOpen}
              onClick={() => { haptic(8); setLevelsOpen((o) => !o); }}
            >
              {levelsOpen ? tx('Hide the levels', 'Ocultar los niveles') : tx(`See all ${allLevels.length} levels`, `Ver los ${allLevels.length} niveles`)}
              <Icon name="chevronDown" size={14} />
            </button>
            <div className={styles.levels} data-open={levelsOpen || undefined} inert={!levelsOpen}>
              <ol className={styles.levelsInner}>
                {allLevels.map((l) => (
                  <li key={l.level} className={styles.level} data-current={l.level === 1 || undefined}>
                    <span className={styles.levelNum}>{l.level}</span>
                    <span>
                      <span className={styles.levelName}>{l.name}{l.level === 1 && <em className={styles.levelHere}>{tx('you start here', 'empiezas aquí')}</em>}</span>
                      <span className={styles.levelLine}>{l.line}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </Section>

      <Section title={tx('Morning check-in', 'Resumen de la mañana')}>
        <p className={styles.ask}>{tx('When should he check in each morning?', '¿A qué hora te manda el resumen cada mañana?')}</p>
        <div className={styles.chipRow} role="group" aria-label={tx('Morning check-in time', 'Hora del resumen de la mañana')}>
          {MORNING_TIMES.map((t) => (
            <Chip key={t} picked={ob.morningAt === t} onClick={() => set({ morningAt: t })}>
              {timeText(t)}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title={tx('Apps Jack can read', 'Apps que Jack puede leer')}>
        {ob.accounts.length ? (
          <ul className={styles.boxRow}>
            {ob.accounts.map((id) => {
              const a = accountInfo(id);
              return (
                <li key={id} className={styles.boxChip}><Icon name={a.icon} size={15} />{a.label}</li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.quiet}>{tx('No accounts yet. You can add them any time.', 'Todavía no hay cuentas. Las puedes agregar cuando quieras.')}</p>
        )}
      </Section>

      <Section title={tx('Phone calls', 'Llamadas')}>
        <p className={styles.ask}>{tx('Jack handles texts, email and DMs. Want your phone answered too? That’s ', 'Jack se encarga de textos, correo y mensajes directos. ¿Quieres que también contesten tu teléfono? Ese es ')}<strong>Jacques</strong>{tx(': Jack with a phone line.', ': Jack con línea de teléfono.')}</p>
        <p className={styles.askSmall}>{tx('About how many calls a day?', '¿Como cuántas llamadas al día?')}</p>
        <div className={styles.calls} role="radiogroup" aria-label={tx('Phone calls a day', 'Llamadas al día')}>
          {callOptions().map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={calls === o.id}
              className={styles.call}
              onClick={() => { haptic(10); set({ callsPerDay: o.id }); }}
            >
              <span className={styles.callLabel}>{o.label}</span>
              <span className={styles.callLine}>{o.line}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title={tx('Price', 'Precio')}>
        {quote ? (
          <div className={styles.priceCard}>
            <div className={styles.hire}>
              <span className={styles.hireName}>Jacques</span>
              <span className={styles.hireRole}>{tx('the pro · a bigger phone line', 'el profesional · una línea de teléfono más grande')}</span>
            </div>
            <p className={styles.quoteBig}>{tx('Keani will quote this', 'Keani te lo cotiza')}</p>
            <p className={styles.noteSub}>{tx('Past about 15 calls a day the setup is custom. The price comes with his review.', 'Con más de unas 15 llamadas al día, la instalación es a la medida. El precio llega con su revisión.')}</p>
          </div>
        ) : gift ? (
          <div className={styles.priceCard}>
            <div className={styles.hire}>
              <span className={styles.hireName}>{plan.name}</span>
              <span className={styles.hireRole}>{plan.role} · {plan.does}</span>
              <span className={`p-badge p-badge--green ${styles.giftBadge}`}><Icon name="gift" size={14} />{tx('Founding gift', 'Regalo de fundador')}</span>
            </div>
            <dl className={styles.receipt}>
              <div className={styles.line}>
                <dt>{tx('Setup', 'Instalación')}<span className={styles.lineSub}>− <Money value={plan.setup} /> {tx('founding gift', 'regalo de fundador')}</span></dt>
                <dd><s className={styles.was}><Money value={plan.setup} /></s><span className={styles.free}>$0</span></dd>
              </div>
              <div className={styles.line}>
                <dt>{tx('Yearly plan', 'Plan anual')}<span className={styles.lineSub}>{tx('− 100% for the first year', '− 100% el primer año')}</span></dt>
                <dd><s className={styles.was}><Money value={price.charge} />{tx('/yr', '/año')}</s><span className={styles.free}>$0</span></dd>
              </div>
              <div className={`${styles.line} ${styles.total}`}>
                <dt>{tx('Due today', 'A pagar hoy')}</dt>
                <dd><span className={styles.totalNum}>$0</span></dd>
              </div>
            </dl>
            <p className={styles.giftEnds}>{tx(`Your free year ends ${yearFromToday()}.`, `Tu año gratis termina el ${yearFromToday()}.`)}</p>
            <p className={styles.noteSub}>{tx('No card needed. Nothing renews on its own: a month before it ends, Jack asks if you want to keep going.', 'No necesitas tarjeta. Nada se renueva solo: un mes antes de que termine, Jack te pregunta si quieres seguir.')}</p>
          </div>
        ) : (
          <>
            <div className={styles.priceCard}>
              <div className={styles.segments} role="radiogroup" aria-label={tx('How often you pay', 'Cada cuánto pagas')}>
                {CYCLES.map((c) => {
                  const p = cyclePrice(plan.monthly, c);
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={cycle === c}
                      className={styles.segment}
                      onClick={() => { haptic(); set({ cycle: c }); }}
                    >
                      <span>{p.label}</span>
                      <span className={styles.segmentNote}>{c === 'monthly' ? tx('Flexible', 'Flexible') : p.note.split(' · ')[0]}</span>
                    </button>
                  );
                })}
              </div>
              <div className={styles.hire}>
                <span className={styles.hireName}>{plan.name}</span>
                <span className={styles.hireRole}>{plan.role} · {plan.does}</span>
                {plan.phone && <span className={`p-badge p-badge--quiet ${styles.giftBadge}`}><Icon name="phone" size={13} />{tx('Phone line', 'Línea de teléfono')}</span>}
              </div>
              <p className={styles.big}>
                <Money value={price.perMonth} className={styles.bigNum} />
                <span className={styles.per}>{tx('/mo', '/mes')}</span>
              </p>
              <p className={styles.billing}>
                {cycle === 'monthly' ? (
                  tx('Billed monthly. Cancel anytime.', 'Se cobra cada mes. Cancela cuando quieras.')
                ) : (
                  <>
                    <span>{tx('Billed', 'Se cobran')} <Money value={price.charge} /> {cycle === 'yearly' ? tx('a year', 'al año') : tx('every 3 months', 'cada 3 meses')}</span>
                    <span className={styles.save}>{tx('Save', 'Ahorras')} <Money value={price.saving} /></span>
                  </>
                )}
              </p>
              <div className={styles.setup}>
                <span>{tx('Setup, one time', 'Instalación, una sola vez')}</span>
                <Money value={plan.setup} className={styles.setupNum} />
              </div>
            </div>
            {plan.id === 'jacques' && (
              <div className={styles.founding}>
                <Icon name="star" size={18} />
                <p>
                  <strong>{tx('Founding offer.', 'Oferta de fundador.')}</strong>{' '}
                  {tx(
                    `The first ${FOUNDING.spots} Jacques clients get setup for ${money(founding.setup)} instead of ${money(plan.setup)} and keep ${money(founding.monthly)} a month for good, in exchange for feedback while he’s new.`,
                    `Los primeros ${FOUNDING.spots} clientes de Jacques pagan ${money(founding.setup)} de instalación en vez de ${money(plan.setup)} y se quedan con ${money(founding.monthly)} al mes para siempre, a cambio de darnos su opinión mientras es nuevo.`,
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title={tx('When he can go live', 'Cuándo puede empezar')}>
        <div className={styles.note}>
          <span className={styles.noteIcon}><Icon name="hourglass" size={22} /></span>
          <div>
            <p className={styles.noteTitle}>{plan.phone ? tx('10–15 business days, sometimes longer', '10 a 15 días hábiles, a veces más') : tx('5–7 business days', '5 a 7 días hábiles')}</p>
            <p className={styles.noteSub}>
              {plan.phone
                ? tx('His phone line needs a texting registration with the phone carriers. That can add 5–15 business days.', 'Su línea de teléfono necesita un registro de textos con las compañías telefónicas. Eso puede sumar de 5 a 15 días hábiles.')
                : tx('He reads the apps you connect (read-only), learns who your clients are, then gets to work.', 'Lee las apps que conectes (solo lectura), aprende quiénes son tus clientes y se pone a trabajar.')}
            </p>
          </div>
        </div>
      </Section>

      <p className={styles.closing}>
        <Icon name="check" size={16} stroke={2.2} />
        {tx('Keani reviews this and gets back to you within 1 business day.', 'Keani lo revisa y te responde en 1 día hábil.')}
      </p>

      <div className="p-step-footer">
        <Button block onClick={next}>{tx('Looks good', 'Se ve bien')}</Button>
      </div>
    </div>
  );
}
