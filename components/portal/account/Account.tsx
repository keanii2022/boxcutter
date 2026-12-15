'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Section, Switch, haptic, useToast } from '../ui';
import { ambientOn, setAmbientOn, setSoundOn, soundOn } from '../desk/shelf/sfx';
import { usePortal } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import type { Cycle, PlanId } from '@/lib/portal/types';
import { BillingSheet } from './BillingSheet';
import { Checklist } from './Checklist';
import { MorningSheet, NotificationsSheet, morningLabel } from './SettingsSheets';
import { freeUntil, longDate } from './dates';
import { levels } from '@/lib/portal/levels';
import { DEMO_EMAIL } from '@/lib/portal/seed';
import { auth, realSignIn } from '@/lib/portal/auth';
import { isPortalAdmin } from '@/lib/portal/adminCloud';
import { useLang } from '@/lib/portal/lang';
import { canPickAccounts, jackRuns } from '@/lib/portal/access';
import { isPlanApproved } from '@/lib/portal/admin';
import styles from './Account.module.css';

type OpenSheet = 'morning' | 'billing' | 'notifications' | null;

export function Account() {
  const { state, update, resetDemo, syncNow } = usePortal();
  const toast = useToast();
  const router = useRouter();
  const { lang, setLang, tx } = useLang();
  const [sheet, setSheet] = useState<OpenSheet>(null);
  // Stable so open sheets don't re-run their focus effect on every store change.
  const close = useCallback(() => setSheet(null), []);

  const { user, plan } = state;
  // Only the sample business gets a wipe button; a real owner never sees it.
  const isDemo = user?.email === DEMO_EMAIL;
  const [confirmReset, setConfirmReset] = useState(false);
  const [sounds, setSounds] = useState(true);
  const [music, setMusic] = useState(true);
  // The home-screen app has no address bar, so Keani reaches the admin view from here.
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (isDemo) return;
    let live = true;
    isPortalAdmin().then((yes) => live && setAdmin(yes), () => {});
    return () => { live = false; };
  }, [isDemo]);
  useEffect(() => {
    // Saved on this phone only, so read after mount; the server renders the defaults.
    const id = window.requestAnimationFrame(() => { setSounds(soundOn()); setMusic(ambientOn()); });
    return () => window.cancelAnimationFrame(id);
  }, []);
  const owner = state.onboarding.signedName ?? user?.firstName ?? '';
  const business = user?.business ?? tx('Your business', 'Tu negocio');
  const connected = state.connections.filter((c) => c.status === 'connected').length;
  // Jack's settings, the billing sheet's card and invoices are the sample's; a real owner sees what's real.
  const runs = jackRuns(state);

  return (
    <main className="p-screen">
      <PageHeader title={tx('Account', 'Cuenta')} />

      <header className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">{business.charAt(0)}</span>
        <div className={styles.who}>
          <h2 className={styles.business}>{business}</h2>
          <p className="p-small">{owner}</p>
          {user?.email && <p className="p-small">{user.email}</p>}
          {user?.founding && (
            <span className={styles.founding}>
              <Icon name="gift" size={14} />
              {tx('Founding client', 'Cliente fundador')} #{user.founding}
            </span>
          )}
        </div>
      </header>

      {plan && <PlanCard planId={plan.id} cycle={plan.cycle} since={plan.since} founding={!!user?.founding} approved={isPlanApproved(state)} />}

      <Checklist onMorning={() => setSheet('morning')} />

      <Section title={tx('Settings', 'Ajustes')}>
        <div className="p-list">
          {admin && <Row icon="shield" title={tx('Keani’s view: clients', 'Vista de Keani: clientes')} href="/portal/admin" />}
          {runs && <Row icon="shield" title={tx('What Jack can do', 'Lo que Jack puede hacer')} sub={`${tx('Level', 'Nivel')} ${state.level} · ${levels()[state.level - 1].name}`} href="/portal/permissions" />}
          {canPickAccounts(state) && <Row icon="plug" title={tx('Connected accounts', 'Cuentas conectadas')} href="/portal/connect" end={state.connections.length ? tx(`${connected} of ${state.connections.length}`, `${connected} de ${state.connections.length}`) : tx('None yet', 'Ninguna aún')} />}
          {runs && (
            <>
              <Row icon="sun" title={tx('Morning check-in', 'Resumen de la mañana')} onClick={() => setSheet('morning')} end={morningLabel(state.onboarding.morningAt)} chevron />
              <Row icon="card" title={tx('Billing', 'Facturación')} onClick={() => setSheet('billing')} chevron />
              <Row icon="bell" title={tx('Notifications', 'Notificaciones')} onClick={() => setSheet('notifications')} chevron />
            </>
          )}
          <Row
            icon="globe"
            title={tx('Language', 'Idioma')}
            onClick={() => { haptic(); setLang(lang === 'es' ? 'en' : 'es'); }}
            end={lang === 'es' ? 'Español' : 'English'}
            chevron
          />
          <Row icon="bell" title={tx('Sounds', 'Sonidos')} end={<Switch on={sounds} label={tx('Sounds', 'Sonidos')} onChange={(on) => { setSounds(on); setSoundOn(on); }} />} />
          {sounds && (
            <Row icon="sparkle" title={tx('Background music', 'Música de fondo')} sub={tx('A soft tune while you work', 'Una melodía suave mientras trabajas')} end={<Switch on={music} label={tx('Background music', 'Música de fondo')} onChange={(on) => { setMusic(on); setAmbientOn(on); }} />} />
          )}
        </div>
      </Section>

      <div className={styles.bottom}>
        {isDemo && (
          <Button
            variant="secondary"
            block
            icon="repeat"
            onClick={() => {
              if (!confirmReset) { haptic(); setConfirmReset(true); return; }
              setConfirmReset(false);
              resetDemo();
              toast(tx('Demo reset. Fresh start.', 'Demo reiniciada. Empiezas de cero.'));
            }}
          >
            {confirmReset ? tx('Tap again to wipe the demo', 'Toca otra vez para borrar la demo') : tx('Reset demo', 'Reiniciar demo')}
          </Button>
        )}
        <Button variant="ghost" block icon="logout" onClick={async () => {
          // Last changes go up first: signed out, this phone can't save them anymore.
          if (realSignIn) { await syncNow(); void auth().signOut(); }
          update((s) => ({ ...s, signedOut: true }));
          router.push('/portal/sign-in');
        }}>
          {tx('Sign out', 'Cerrar sesión')}
        </Button>
      </div>

      <MorningSheet open={sheet === 'morning'} onClose={close} />
      <BillingSheet open={sheet === 'billing'} onClose={close} />
      <NotificationsSheet open={sheet === 'notifications'} onClose={close} />
    </main>
  );
}

function PlanCard({ planId, cycle, since, founding, approved }: { planId: PlanId; cycle: Cycle; since: string; founding: boolean; approved: boolean }) {
  const { tx } = useLang();
  const price = planPrice(planId);
  const billed = cyclePrice(price.monthly, cycle);
  const per = billed.months === 12 ? tx('a year', 'al año') : billed.months === 3 ? tx('a quarter', 'al trimestre') : tx('a month', 'al mes');

  return (
    <section className={`p-card ${styles.plan}`} aria-label={tx('Your plan', 'Tu plan')}>
      <span className="p-eyebrow">{approved ? tx('Your plan', 'Tu plan') : tx('The plan you asked for · Keani is reviewing it', 'El plan que pediste · Keani lo está revisando')}</span>
      <div className={styles.planName}>
        <span className="p-title-m">{price.name}</span>
        <span className="p-body-2">{price.role} · {price.does}</span>
      </div>

      {founding ? (
        <>
          <dl className={styles.prices}>
            <div><dt>{billed.label}</dt><dd><s>{money(billed.charge)} {per}</s> <strong>$0</strong></dd></div>
            <div><dt>{tx('Setup', 'Instalación')}</dt><dd><s>{money(price.setup)}</s> <strong>$0</strong></dd></div>
          </dl>
          <p className={styles.freeUntil}>{tx('Free for your first year, until', 'Gratis tu primer año, hasta el')} {longDate(freeUntil(since))}</p>
          <p className="p-small">{tx('No card needed during your free year. Nothing renews on its own.', 'No necesitas tarjeta durante tu año gratis. Nada se renueva solo.')}</p>
        </>
      ) : (
        <dl className={styles.prices}>
          <div><dt>{billed.label}</dt><dd><strong>{money(billed.charge)}</strong> {per}</dd></div>
          {billed.months > 1 && <div><dt>{tx('Works out to', 'Te sale a')}</dt><dd>{money(billed.perMonth)} {tx('a month', 'al mes')} · {billed.note}</dd></div>}
        </dl>
      )}
    </section>
  );
}
