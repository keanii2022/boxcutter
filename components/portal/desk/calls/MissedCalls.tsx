'use client';

// Home's "Needs you" card for missed calls: Jack lines up a text-back for each, the owner edits if they like and taps Send.
// Handled calls fold away; when the last one goes, the whole card folds up and disappears.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic, timeLabel, useToast } from '@/components/portal/ui';
import { textBackFor } from '@/lib/portal/desk/calls';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { MissedCall, PortalState } from '@/lib/portal/types';
import { both, useLang } from '@/lib/portal/lang';
import s from './calls.module.css';

/** The demo's unknown caller is named in whichever language the demo was built in. */
const isUnknown = (call: MissedCall) => call.from === 'Unknown caller' || call.from === 'Número desconocido';

/** Matches the fold-away transition in calls.module.css. */
const FOLD_MS = 380;

export function MissedCalls() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const waiting = state.desk.missedCalls.filter((c) => !c.textedBack);
  if (!waiting.length) return null;

  const textsConnected = state.connections.some((c) => c.account === 'iphone-texts' && c.status === 'connected');
  const allLeaving = waiting.every((c) => leaving.includes(c.id));
  const textFor = (call: MissedCall) => texts[call.id] ?? textBackFor(call, state.user);

  const send = (call: MissedCall) => {
    const body = textFor(call).trim();
    if (!body || leaving.includes(call.id)) return;
    haptic(20);
    setLeaving((ids) => [...ids, call.id]);
    const activityId = newId();
    timers.current.push(setTimeout(() => {
      update((st) => ({
        ...st,
        desk: { ...st.desk, missedCalls: st.desk.missedCalls.map((c) => (c.id === call.id ? { ...c, textedBack: true } : c)) },
        activity: [{
          id: activityId, at: nowIso(), kind: 'replied',
          text: both(`Texted back ${isUnknown(call) ? call.number : call.from} after a missed call`, `Le respondiste por mensaje a ${isUnknown(call) ? call.number : call.from} después de una llamada perdida`),
        }, ...st.activity],
      }));
      setLeaving((ids) => ids.filter((id) => id !== call.id));
      const who = isUnknown(call) ? call.number : call.from.split(' ')[0];
      toast(tx(`Texted ${who}`, `Mensaje enviado a ${who}`), {
        label: tx('Undo', 'Deshacer'),
        run: () => update((st: PortalState) => ({
          ...st,
          desk: { ...st.desk, missedCalls: st.desk.missedCalls.map((c) => (c.id === call.id ? { ...c, textedBack: false } : c)) },
          activity: st.activity.filter((a) => a.id !== activityId),
        })),
      });
    }, FOLD_MS));
  };

  return (
    <section className={s.fold} data-closing={allLeaving} aria-label={tx('Missed calls', 'Llamadas perdidas')}>
      <div className={s.foldInner}>
        <div className={s.card}>
          <header className={s.head}>
            <span className={s.headIcon}><MissedGlyph /></span>
            <h2 className={s.title}>{waiting.length === 1 ? tx('A missed call', 'Una llamada perdida') : tx(`${waiting.length} missed calls`, `${waiting.length} llamadas perdidas`)}</h2>
            <span className={s.headSub}>{tx('I wrote a text back. Edit it or just send.', 'Te escribí una respuesta. Edítala o envíala así.')}</span>
          </header>

          <ul className={s.list}>
            {waiting.map((call) => (
              <li key={call.id} className={s.fold} data-closing={leaving.includes(call.id)}>
                <div className={s.foldInner}>
                  <div className={s.call}>
                    <div className={s.who}>
                      <span className={s.name}>{call.from}</span>
                      <span className={s.meta}>{call.number} · {timeLabel(call.at)}</span>
                      {call.note && <span className={s.note}>{call.note}</span>}
                    </div>
                    <textarea
                      className={s.replyField}
                      rows={3}
                      ref={fitHeight}
                      value={textFor(call)}
                      aria-label={tx(`Text back to ${call.from}`, `Respuesta para ${call.from}`)}
                      onChange={(e) => { fitHeight(e.target); setTexts((t) => ({ ...t, [call.id]: e.target.value })); }}
                    />
                    <div className={s.actions}>
                      <a className={s.callBack} href={`tel:${call.number.replace(/[^\d+]/g, '')}`} onClick={() => haptic()}>
                        <Icon name="phone" size={16} />{tx('Call back', 'Llamar')}
                      </a>
                      <button type="button" className="p-btn p-btn--primary p-btn--s" disabled={!textFor(call).trim()} onClick={() => send(call)}>
                        <Icon name="send" size={16} />{tx('Send text', 'Enviar mensaje')}
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {!textsConnected && (
            <p className={s.connectLine}>
              {tx('Texts go out from your number once it’s connected. ', 'Los mensajes salen de tu número cuando lo conectes. ')}
              <Link href="/portal/connect">{tx('Connect', 'Conectar')}</Link>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Grows a textarea to fit its text: once on mount (ref) and again on every edit. */
function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
}

/** A phone with a little arrow off it: the usual missed-call mark. */
function MissedGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 4h3l1.6 4-2 1.3a11 11 0 0 0 7.1 7.1l1.3-2 4 1.6v3a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z" />
      <path d="M15 3l6 6M21 3l-6 6" />
    </svg>
  );
}
