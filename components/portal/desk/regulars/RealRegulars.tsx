'use client';

// A real owner's people: who they kept from the Gmail sweep, in three plain groups. Tapping someone opens
// the owner's own mail app; nothing here sends, and there is no scripted win-back.
import Link from 'next/link';
import { useRef } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic, useToast } from '@/components/portal/ui';
import { localeOf, useLang } from '@/lib/portal/lang';
import { PEOPLE_GROUPS, groupKept, lastMailAt, mailtoHref, removePerson, restorePerson, type PeopleGroup, type Removed } from '@/lib/portal/people';
import { usePortal } from '@/lib/portal/store';
import type { Customer } from '@/lib/portal/types';
import s from './regulars.module.css';

export function RealRegulars() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx, lang } = useLang();
  const groups = groupKept(state.desk.customers);
  const total = PEOPLE_GROUPS.reduce((n, g) => n + groups[g].length, 0);

  const title: Record<PeopleGroup, string> = {
    quote: tx('Open quotes', 'Cotizaciones abiertas'),
    regular: tx('Regulars', 'Clientes fijos'),
    customer: tx('Past customers', 'Clientes anteriores'),
  };

  const lastEmail = (c: Customer) =>
    lastMailAt(c) > 0 && tx('Last email', 'Último correo') + ' ' + new Date(lastMailAt(c)).toLocaleDateString(localeOf(lang), { month: 'short', day: 'numeric' });

  const removals = useRef<Removed[]>([]);
  const remove = (c: Customer) => {
    haptic(12);
    const { removed } = removePerson(state.desk.customers, c.id);
    if (!removed) return;
    removals.current.push(removed);
    update((st) => ({ ...st, desk: { ...st.desk, customers: removePerson(st.desk.customers, c.id).customers } }));
    toast(tx(`Removed ${c.name}.`, `Quitaste a ${c.name}.`), {
      label: tx('Undo', 'Deshacer'),
      run: () => update((st) => ({ ...st, desk: { ...st.desk, customers: restorePerson(st.desk.customers, removed, removals.current) } })),
    });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">{tx('From your Gmail', 'De tu Gmail')}</span>
        <h1 className="p-title">{tx('Your people', 'Tu gente')}</h1>
      </header>

      {total === 0 ? (
        <div className={s.empty}>
          <div className={s.orbit} aria-hidden="true">
            <span /><span /><span />
            <i />
          </div>
          <p className={s.emptyTitle}>{tx('Nobody kept yet', 'Todavía no guardas a nadie')}</p>
          <p className={s.emptyLine}>{tx(
            'Let Jack read your Gmail. The people you keep show up here.',
            'Deja que Jack lea tu Gmail. La gente que guardes aparece aquí.',
          )}</p>
          <Link href="/portal/sweep" className={`p-btn p-btn--primary p-btn--block ${s.emptyBtn}`} onClick={() => haptic()}>
            <Icon name="inbox" size={19} />{tx('Read my Gmail', 'Leer mi Gmail')}
          </Link>
          <p className={s.emptyFine}>{tx('Read-only. Jack can’t send or change anything there.', 'Solo lectura. Jack no puede enviar ni cambiar nada ahí.')}</p>
        </div>
      ) : (
        <>
          <p className={s.peopleIntro}>{tx(
            `${total} ${total === 1 ? 'person' : 'people'} you kept. Tap one to email them from your own mail app.`,
            `${total} ${total === 1 ? 'persona que guardaste' : 'personas que guardaste'}. Toca una para escribirle desde tu app de correo.`,
          )}</p>

          {PEOPLE_GROUPS.map((g) => groups[g].length > 0 && (
            <section key={g} className={s.group} aria-label={title[g]}>
              <div className={s.groupHead}>
                <h2 className={s.groupTitle}>{title[g]}</h2>
                <span className={s.groupHint}>{groups[g].length}</span>
              </div>
              <ul className={s.people}>
                {groups[g].map((c) => {
                  const href = mailtoHref(c.email);
                  return (
                  <li key={c.id} className={s.person}>
                    {href ? (
                      <a href={href} className={s.personMain} onClick={() => haptic()}>
                        <PersonLines person={c} last={lastEmail(c)} />
                      </a>
                    ) : (
                      <span className={s.personMain}><PersonLines person={c} last={lastEmail(c)} /></span>
                    )}
                    <button type="button" className={s.personRemove} onClick={() => remove(c)} aria-label={tx(`Remove ${c.name}`, `Quitar a ${c.name}`)}>
                      <Icon name="trash" size={18} />
                    </button>
                  </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <Link href="/portal/sweep" className={s.again} onClick={() => haptic()}>
            <Icon name="repeat" size={17} />{tx('Sweep again', 'Repasar otra vez')}
          </Link>
        </>
      )}
    </main>
  );
}

function PersonLines({ person, last }: { person: Customer; last?: string | false }) {
  return (
    <>
      <span className={s.personName}>{person.name}</span>
      {person.email && <span className={s.personLine}>{person.email}</span>}
      {person.mailSeen?.quoteSubject && <span className={s.personLine}>“{person.mailSeen.quoteSubject}”</span>}
      {last && <span className={s.personDate}>{last}</span>}
    </>
  );
}
