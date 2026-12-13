'use client';

import { useState, type CSSProperties } from 'react';
import type { StepProps } from './steps';
import { Button } from '../ui';
import { Icon } from '../Icon';
import { usePortal } from '@/lib/portal/store';
import { guessTrade } from '@/lib/portal/trades';
import { kindByLabel, customKind, isSoloKind, PERSONAL_KIND, type Kind } from '@/lib/portal/kinds';
import { tr, useLang } from '@/lib/portal/lang';
import type { IconName } from '@/lib/portal/types';
import { KindPicker } from './KindPicker';
import styles from './Welcome.module.css';

const nextUp = (): { icon: IconName; title: string; line: string }[] => [
  { icon: 'sparkle', title: tr('Pick what I take on', 'Elige lo que me toca'), line: tr('A few taps, no typing', 'Unos toques, sin escribir') },
  { icon: 'plug', title: tr('Connect your accounts', 'Conecta tus cuentas'), line: tr('Only the ones you use', 'Solo las que usas') },
  { icon: 'signature', title: tr('Check your plan and sign', 'Revisa tu plan y firma'), line: tr('You can pause me anytime', 'Me puedes pausar cuando quieras') },
];

const slot = (i: number) => ({ '--i': i }) as CSSProperties;

export function Welcome({ next, firstName, gift }: StepProps) {
  const { state, update } = usePortal();
  const { tx } = useLang();
  // Decided once, so the fields don't vanish the moment the name is saved.
  const [askDetails] = useState(() => !state.user?.firstName || !state.user?.business);
  const [name, setName] = useState(state.user?.firstName ?? '');
  const [business, setBusiness] = useState(state.user?.business ?? '');
  const [kinds, setKinds] = useState<Kind[]>(() => {
    const saved = state.user?.kinds ?? (state.user?.kind ? [state.user.kind] : []);
    return saved.map((label) => kindByLabel(label) ?? customKind(label));
  });
  // "Just an idea" or "no business, just me": nothing to name yet, so the business name is optional.
  const idea = kinds.some(isSoloKind);
  const personal = kinds[0]?.label === PERSONAL_KIND.label;
  // The sample wording follows their first listed pick, else the business name.
  const listed = kinds.find((k) => k.group !== 'Other');
  const trade = listed ? listed.trade : guessTrade(business);
  const ready = !askDetails || (name.trim() !== '' && (idea || business.trim() !== ''));

  const go = () => {
    if (!ready) return;
    if (askDetails) {
      const details = { firstName: name.trim(), business: personal ? name.trim() : business.trim() || tx(`${name.trim()}'s idea`, `La idea de ${name.trim()}`), trade, kind: kinds[0]?.label, kinds: kinds.map((k) => k.label) };
      update((s) => ({ ...s, user: s.user ? { ...s.user, ...details } : { ...details, email: '' } }));
    }
    next();
  };

  // Each piece rises in on its own slot; the gift banner, when there is one, takes the first.
  let i = gift ? 1 : 0;

  return (
    <div className={styles.welcome}>
      {gift && (
        <div className={`${styles.gift} ${styles.rise}`} style={slot(0)}>
          <span className={styles.giftIcon}><Icon name="gift" size={20} /></span>
          <p>{tx('Keani set this one up for you: your first agent is on the house.', 'Keani te preparó esto: tu primer ayudante va por cuenta de la casa.')}</p>
        </div>
      )}

      <div className={`${styles.mark} ${styles.rise}`} style={slot(i++)} aria-hidden="true">
        <Icon name="box" size={30} />
      </div>
      <h1 className={`p-title ${styles.title} ${styles.rise}`} style={slot(i++)}>
        {!askDetails && firstName ? tx(`Hi ${firstName}`, `Hola, ${firstName}`) : tx('Welcome', 'Bienvenido')}
      </h1>
      <p className={`${styles.intro} ${styles.rise}`} style={slot(i++)}>
        {tx('I’m Jack. I take the busywork off your plate, and nothing goes out without your OK.', 'Soy Jack. Te quito el trabajo pesado de encima, y nada sale sin tu OK.')}
      </p>

      {askDetails && (
        <div className={`${styles.fields} ${styles.rise}`} style={slot(i++)}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{tx('Your first name', 'Tu nombre')}</span>
            <input
              className="p-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="next"
            />
          </label>
          <KindPicker value={kinds} onChange={setKinds} />
          {!personal && <label className={styles.field}>
            <span className={styles.fieldLabel}>{idea ? tx('A working name, if you have one', 'Un nombre provisional, si ya tienes uno') : tx('Your business name', 'El nombre de tu negocio')}</span>
            <input
              className="p-field"
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              autoComplete="organization"
              autoCapitalize="words"
              enterKeyHint="go"
              onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
            />
          </label>}
        </div>
      )}

      <section className={`${styles.next} ${styles.rise}`} style={slot(i++)} aria-labelledby="welcome-next">
        <div className={styles.nextHead}>
          <h2 id="welcome-next" className={styles.nextTitle}>{tx('What’s next', 'Lo que sigue')}</h2>
          <span className={styles.time}><Icon name="clock" size={15} />{tx('About 3 minutes', 'Como 3 minutos')}</span>
        </div>
        <ol className={styles.steps}>
          {nextUp().map((item, n) => (
            <li key={item.title} className={styles.step}>
              <span className={styles.stepNum}>{n + 1}</span>
              <span className={styles.stepText}>
                <span className={styles.stepTitle}>{item.title}</span>
                <span className={styles.stepLine}>{item.line}</span>
              </span>
              <span className={styles.stepIcon}><Icon name={item.icon} size={18} /></span>
            </li>
          ))}
        </ol>
      </section>

      <div className={`p-step-footer ${styles.rise}`} style={slot(i)}>
        <Button block onClick={go} disabled={!ready}>
          {tx('Let’s go', 'Vamos')} <Icon name="arrowRight" size={18} />
        </Button>
      </div>
    </div>
  );
}
