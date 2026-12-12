'use client';

import { useState } from 'react';
import { Caveat } from 'next/font/google';
import { PAYING, REFUNDS, TRUST } from '../../../prototype/alley/jack/facts.js';
import { usePortal } from '@/lib/portal/store';
import { both, localeOf, tr, useLang } from '@/lib/portal/lang';
import type { IconName } from '@/lib/portal/types';
import type { StepProps } from './steps';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import s from './Agreement.module.css';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'], display: 'swap' });

const points = (): { icon: IconName; title: string; line: string }[] => [
  { icon: 'send', title: tr('Jack asks first', 'Jack pregunta primero'), line: tr('He starts at Level 1. Nothing goes out until you say OK.', 'Empieza en el Nivel 1. Nada sale hasta que des tu OK.') },
  { icon: 'pause', title: tr('Pause him anytime', 'Páusalo cuando quieras'), line: tr('One tap stops everything, and one tap starts him again.', 'Un toque detiene todo, y otro toque lo vuelve a arrancar.') },
  { icon: 'signature', title: tr('You decide his freedom', 'Tú decides su libertad'), line: tr('Giving him more is a request you sign. Taking it away is instant.', 'Darle más es una solicitud que firmas. Quitársela es al instante.') },
  { icon: 'lock', title: tr('You pick what he can touch', 'Tú eliges qué puede tocar'), line: tr('Connect each account on that company’s own page and choose what Jack may do there. Keani never sees your passwords.', 'Conecta cada cuenta en la página de esa compañía y elige qué puede hacer Jack ahí. Keani nunca ve tus contraseñas.') },
  { icon: 'card', title: tr('Paying and refunds', 'Pagos y reembolsos'), line: tr('Pay setup now and the first month is free, or pay setup when he goes live. Change your mind within 48 hours, before setup starts, and you get your money back.', 'Paga la instalación ahora y el primer mes es gratis, o págala cuando empiece. Si cambias de opinión en 48 horas, antes de que empiece la instalación, te devolvemos tu dinero.') },
  { icon: 'repeat', title: tr('Cancel the monthly anytime', 'Cancela la mensualidad cuando quieras'), line: tr('Stop whenever you want. The month already started isn’t refunded.', 'Para cuando quieras. El mes ya empezado no se reembolsa.') },
];

// The facts file talks about clients in the third person; the agreement talks to them.
const toYou = (text: string) =>
  text.replace(/\bthey\b/g, 'you').replace(/\bThey\b/g, 'You').replace(/\bthem\b/g, 'you').replace(/\btheir\b/g, 'your');

const [LEVEL_ONE, COLD_OUTREACH, FREEDOM, PAUSE, ACCOUNTS, DISCONNECT] = TRUST.map(toYou);

const FULL_AGREEMENT: { title: string; lines: string[] }[] = [
  { title: 'What Jack does', lines: [`Jack works for your business on the tasks you picked. ${LEVEL_ONE}`, COLD_OUTREACH] },
  { title: 'Pausing', lines: [`${PAUSE} Resume whenever you’re ready.`] },
  { title: 'Freedom and levels', lines: [FREEDOM] },
  { title: 'Your accounts', lines: [ACCOUNTS, DISCONNECT] },
  { title: 'Paying', lines: PAYING.map(toYou) },
  { title: 'Refunds', lines: REFUNDS.map(toYou) },
  {
    title: 'Cancelling',
    lines: ['You can cancel the monthly plan anytime from your account. The month already started isn’t refunded.'],
  },
];

// The same agreement in Spanish. The English comes from prototype/alley/jack/facts.js; when a line there
// changes, change its match here too.
const FULL_AGREEMENT_ES: { title: string; lines: string[] }[] = [
  {
    title: 'Lo que hace Jack',
    lines: [
      'Jack trabaja para tu negocio en las tareas que elegiste. Jack empieza en el Nivel 1: cada correo, texto, publicación y respuesta espera tu OK antes de salir.',
      'Escribirle por primera vez a gente que no te ha contactado siempre necesita tu OK, sea cual sea su nivel.',
    ],
  },
  { title: 'Pausar', lines: ['Un toque pausa a Jack. Mientras está en pausa, no sale nada. Reanúdalo cuando estés listo.'] },
  { title: 'Libertad y niveles', lines: ['Darle más libertad a Jack es una solicitud firmada. Keani la revisa y la prueba antes de activarla. Quitarle una libertad es al instante.'] },
  {
    title: 'Tus cuentas',
    lines: [
      'Conectas cada cuenta en la página de acceso de esa compañía y eliges exactamente qué puede hacer Jack ahí, cuenta por cuenta. Keani nunca ve ni guarda tus contraseñas.',
      'Puedes desconectar cualquier cuenta cuando quieras, desde el portal o desde la configuración de esa compañía.',
    ],
  },
  {
    title: 'Pagos',
    lines: [
      'Opción 1: pagas la instalación por adelantado al comprar, y el primer mes es gratis.',
      'Opción 2: pagas el primer mes al comprar, y la instalación cuando empiece, después de la prueba (una llamada de prueba con Jacques, una semana de borradores de muestra con Jack). La instalación al empezar se puede dividir: con Jacques son $500 al empezar y $500 el mes siguiente; con Jack son $500 al empezar o dos pagos de $250.',
      'Si falta un pago, Jack se pausa hasta que se ponga al día.',
    ],
  },
  {
    title: 'Reembolsos',
    lines: [
      'Instalación pagada al empezar: el primer mes se devuelve completo dentro de 48 horas, antes de que empiece la instalación. Si cancelas durante la preparación: se devuelve la mitad del primer mes. Si no te gusta en la prueba: te saltas la instalación y cancelas, y solo se queda el primer mes. Después de empezar: cancela cuando quieras, sin reembolso del mes ya empezado.',
      'Instalación pagada por adelantado: se devuelve todo dentro de 48 horas, antes de que empiece la instalación. Si cancelas durante la preparación: se devuelve la instalación más la mitad del precio de un mes. Si no te gusta en la prueba: se devuelve la instalación menos el precio de un mes, igual que si pagaras después. De cualquier forma, una prueba que no te gusta te cuesta un mes y nada más. Después de empezar: la instalación no es reembolsable, y puedes cancelar la mensualidad cuando quieras.',
      'Si las preguntas de la instalación quedan sin respuesta 14 días, el pedido se pausa: lo retomas, o te devolvemos la mitad del primer mes.',
    ],
  },
  {
    title: 'Cancelar',
    lines: ['Puedes cancelar el plan mensual cuando quieras desde tu cuenta. El mes ya empezado no se reembolsa.'],
  },
];

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function Agreement({ ob, set, next }: StepProps) {
  const { logHistory } = usePortal();
  const { tx, lang } = useLang();
  const [name, setName] = useState(ob.signedName ?? '');
  const [fullOpen, setFullOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const today = new Date().toLocaleDateString(localeOf(lang), { month: 'long', day: 'numeric', year: 'numeric' });
  const canSign = wordCount(name) >= 2 && !signing;

  const sign = () => {
    if (!canSign) return;
    const signedName = name.trim().replace(/\s+/g, ' ');
    setSigning(true);
    haptic(20);
    set({ signedName, signedAt: new Date().toISOString() });
    logHistory('you', both('Signed the agreement', 'Firmó el acuerdo'));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(next, reduced ? 250 : 1100);
  };

  return (
    <div className={s.agreement}>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('The agreement', 'El acuerdo')}</span>
        <h1 className="p-title">{tx('The short version', 'La versión corta')}</h1>
        <p className="p-body-2">{tx('Everything that matters, in plain words.', 'Todo lo importante, en palabras sencillas.')}</p>
      </header>

      <ul className={s.points}>
        {points().map((point, i) => (
          <li key={point.title} className={s.point} style={{ animationDelay: `${60 + i * 50}ms` }}>
            <span className={s.pointIcon}><Icon name={point.icon} size={20} /></span>
            <span className={s.pointText}>
              <span className={s.pointTitle}>{point.title}</span>
              <span className={s.pointLine}>{point.line}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className={s.full}>
        <button
          type="button"
          className={s.fullToggle}
          aria-expanded={fullOpen}
          aria-controls="full-agreement"
          onClick={() => { haptic(); setFullOpen((open) => !open); }}
        >
          <Icon name="book" size={18} />
          <span>{tx('Read the full agreement', 'Leer el acuerdo completo')}</span>
          <Icon name="chevronDown" size={18} className={s.chevron} />
        </button>
        <div id="full-agreement" className={s.fullBody} data-open={fullOpen} inert={!fullOpen}>
          <div className={s.fullInner}>
            {(lang === 'es' ? FULL_AGREEMENT_ES : FULL_AGREEMENT).map((section) => (
              <section key={section.title} className={s.fullSection}>
                <h2 className={s.fullTitle}>{section.title}</h2>
                {section.lines.map((line) => <p key={line}>{line}</p>)}
              </section>
            ))}
          </div>
        </div>
      </div>

      <section className={s.signBox} data-signed={signing}>
        <label htmlFor="sign-name" className={s.signLabel}>{tx('Type your full name to sign', 'Escribe tu nombre completo para firmar')}</label>
        <input
          id="sign-name"
          className="p-field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') sign(); }}
          placeholder={tx('First and last name', 'Nombre y apellido')}
          autoComplete="name"
          autoCapitalize="words"
          spellCheck={false}
          disabled={signing}
        />
        <div className={s.signature} aria-hidden="true">
          <span className={`${caveat.className} ${s.ink}`} data-empty={!name.trim()}>
            {name.trim() || tx('Your signature', 'Tu firma')}
          </span>
          <span className={s.signLine} />
          <span className={s.signCheck}><Icon name="check" size={16} stroke={2.6} /></span>
        </div>
        <p className={s.signMeta}>
          <span>{tx('Signed', 'Firmado el')} {today}</span>
          {signing && <span className={s.signedNote} role="status">{tx('Signed. Thank you.', 'Firmado. Gracias.')}</span>}
        </p>
      </section>

      <div className="p-step-footer">
        <Button block icon="signature" disabled={!canSign} onClick={sign}>{tx('Sign and continue', 'Firmar y seguir')}</Button>
      </div>
    </div>
  );
}
