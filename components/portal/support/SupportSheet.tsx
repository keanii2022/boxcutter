'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet, Switch, haptic, timeLabel } from '../ui';
import { accountInfo, accountLabel } from '@/lib/portal/catalog';
import { both, localeOf, useLang } from '@/lib/portal/lang';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { AccountId, SupportTicket } from '@/lib/portal/types';
import { jackRuns } from '@/lib/portal/access';
import s from './SupportSheet.module.css';

type Problem = 'wrong-sent' | 'wrong-people' | 'hacked' | 'question';

const PROBLEMS: { id: Problem; label: string; es: string }[] = [
  { id: 'wrong-sent', label: 'Something wrong went out', es: 'Salió algo que no debía' },
  { id: 'wrong-people', label: 'He’s messaging the wrong people', es: 'Le está escribiendo a quien no es' },
  { id: 'hacked', label: 'An account looks hacked', es: 'Una cuenta parece hackeada' },
  { id: 'question', label: 'Just a question', es: 'Solo una pregunta' },
];

const TICK_MS = 750;

const clock = (iso: string) => new Date(iso).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

const TICKET_STATUS: Record<SupportTicket['status'], { label: string; es: string; tone: string }> = {
  'waiting-keani': { label: 'Keani’s on it', es: 'Keani ya está en eso', tone: '' },
  open: { label: 'Passed on', es: 'Enviado', tone: 'p-badge--quiet' },
  handled: { label: 'Handled', es: 'Resuelto', tone: 'p-badge--green' },
};

export function SupportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update, logActivity, logHistory, setPaused } = usePortal();
  const { tx } = useLang();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [details, setDetails] = useState('');
  const [account, setAccount] = useState<AccountId | null>(null);
  const [sent, setSent] = useState<SupportTicket | null>(null);
  const [ticked, setTicked] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [wasOpen, setWasOpen] = useState(open);
  // Pausing and the urgent playback act on Jack, so they're the sample's. A real owner writes Keani, and it
  // lands in Keani's client list.
  const runs = jackRuns(state);

  // Each time the sheet opens it starts fresh at "What's going on?".
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setProblem(runs ? null : 'question');
      setDetails('');
      setAccount(null);
      setSent(null);
      setTicked(0);
    }
  }

  // Closing stops the checklist playback; the actions themselves already happened.
  useEffect(() => {
    if (!open) return;
    const pending = timers.current;
    return () => { pending.forEach(clearTimeout); pending.length = 0; };
  }, [open]);

  const connected = state.connections.filter((c) => c.status === 'connected');
  const urgent = problem !== null && problem !== 'question';
  const waitingDrafts = state.drafts.filter((d) => d.status === 'waiting').length;
  const openTickets = state.support.filter((t) => t.status !== 'handled');

  const send = () => {
    if (!problem) return;
    const picked = PROBLEMS.find((p) => p.id === problem)!;
    const label = tx(picked.label, picked.es);
    const text = !runs ? details.trim() : details.trim() ? `${label}: ${details.trim()}` : label;
    if (!text) return;
    const at = nowIso();

    if (!urgent) {
      const ticket: SupportTicket = { id: newId(), at, text, urgent: false, actions: [], status: 'open' };
      update((st) => ({ ...st, support: [ticket, ...st.support] }));
      logHistory('you', both(`Asked Keani a question: ${picked.label}`, `Le preguntó algo a Keani: ${picked.es}`));
      setSent(ticket);
      return;
    }

    // Safety first: everything actually happens now; the checklist below just plays it back.
    const actions = [tx('Paused everything going out', 'Pausé todo lo que sale'), tx('Cancelled queued sends', 'Cancelé los envíos en fila')];
    if (!state.paused) setPaused(true);
    logActivity('system', waitingDrafts > 0
      ? both(
        `Held ${waitingDrafts} waiting ${waitingDrafts === 1 ? 'draft' : 'drafts'}. Nothing goes out while Jack is paused.`,
        `${waitingDrafts === 1 ? 'Se detuvo 1 borrador pendiente' : `Se detuvieron ${waitingDrafts} borradores pendientes`}. No sale nada mientras Jack esté en pausa.`,
      )
      : both('Nothing was queued. Nothing goes out while Jack is paused.', 'No había nada en fila. No sale nada mientras Jack esté en pausa.'));
    if (problem === 'hacked' && account) {
      const en = accountLabel(account, 'en');
      const es = accountLabel(account, 'es');
      actions.push(tx(`Disconnected ${en}`, `Desconecté ${es}`));
      update((st) => ({ ...st, connections: st.connections.map((c) => (c.account === account ? { ...c, status: 'revoked', at } : c)) }));
      logActivity('system', both(`Disconnected ${en} after a hacked-account report.`, `Desconectó ${es} después de un aviso de cuenta hackeada.`));
      logHistory('Jack', both(`Disconnected ${en}: you reported it looked hacked`, `Desconectó ${es}: avisaste que parecía hackeada`));
    }
    // Always last: the playback below shows it with the time Keani was reached.
    actions.push(tx('Texted and notified Keani', 'Le escribí y avisé a Keani'));
    const ticket: SupportTicket = { id: newId(), at, text, urgent: true, actions, status: 'waiting-keani' };
    update((st) => ({ ...st, support: [ticket, ...st.support] }));
    logHistory('you', both(`Asked for urgent help: ${picked.label}`, `Pidió ayuda urgente: ${picked.es}`));

    setSent(ticket);
    setTicked(0);
    timers.current.push(...actions.map((_, i) => setTimeout(() => { haptic(10); setTicked(i + 1); }, TICK_MS * (i + 1))));
  };

  const pickProblem = (id: Problem) => {
    haptic(10);
    setProblem(id);
    if (id !== 'hacked') setAccount(null);
  };

  return (
    <Sheet open={open} onClose={onClose} title={tx('Help, any time', 'Ayuda, a cualquier hora')}>
      {runs && <div className={s.pause} data-paused={state.paused}>
        <div className={s.pauseText}>
          <span className={s.pauseTitle}>
            <Icon name="pause" size={18} stroke={2} />
            {state.paused ? tx('Jack is paused', 'Jack está en pausa') : tx('Pause Jack', 'Pausar a Jack')}
          </span>
          <span className="p-small">{state.paused ? tx('Nothing goes out until you turn this off.', 'No sale nada hasta que lo apagues.') : tx('Stops everything going out, right away.', 'Detiene todo lo que sale, al instante.')}</span>
        </div>
        <Switch on={state.paused} label={tx('Pause Jack', 'Pausar a Jack')} onChange={setPaused} />
      </div>}

      {!sent && (
        <div className={s.form}>
          <h3 className={s.heading}>{runs ? tx('What’s going on?', '¿Qué está pasando?') : tx('Message Keani', 'Escríbele a Keani')}</h3>
          {runs && <div className={s.problems} role="radiogroup" aria-label={tx('What’s going on?', '¿Qué está pasando?')}>
            {PROBLEMS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={problem === p.id} className={s.problem} onClick={() => pickProblem(p.id)}>
                <span className={s.radio} aria-hidden="true" />
                {tx(p.label, p.es)}
              </button>
            ))}
          </div>}

          {problem === 'hacked' && connected.length > 0 && (
            <div className={s.accounts}>
              <p className="p-small">{tx('Which one? I’ll cut it off right away.', '¿Cuál? La desconecto al instante.')}</p>
              <div className={s.accountChips}>
                {connected.map((c) => (
                  <button key={c.account} type="button" className="p-chip" aria-pressed={account === c.account} onClick={() => { haptic(); setAccount(c.account); }}>
                    <Icon name={accountInfo(c.account).icon} size={16} />
                    {accountInfo(c.account).label}
                  </button>
                ))}
                <button type="button" className="p-chip" aria-pressed={account === null} onClick={() => { haptic(); setAccount(null); }}>{tx('Not sure', 'No sé')}</button>
              </div>
            </div>
          )}

          <textarea
            className={`p-field ${s.details}`}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={runs ? tx('Anything else? A name, a time, what you saw. (Optional)', '¿Algo más? Un nombre, una hora, lo que viste. (Opcional)') : tx('A question, a problem, anything.', 'Una pregunta, un problema, lo que sea.')}
            aria-label={tx('Details', 'Detalles')}
            rows={3}
          />

          {problem === 'question' && (
            <p className="p-small">{runs
              ? tx('Keani answers in business hours (Mon–Fri, 9am–6pm). I’ll pass this on now.', 'Keani contesta en horario de oficina (lun–vie, 9am–6pm). Se lo paso ahora.')
              : tx('It goes to Keani’s client list. Answers come in business hours (Mon–Fri, 9am–6pm).', 'Llega a la lista de clientes de Keani. Las respuestas llegan en horario de oficina (lun–vie, 9am–6pm).')}</p>
          )}
          {urgent && (
            <p className="p-small">{tx('I’ll act right now and get Keani, any hour.', 'Actúo ahora mismo y busco a Keani, a cualquier hora.')}</p>
          )}

          <Button block variant={urgent ? 'danger' : 'primary'} icon={urgent ? 'alert' : 'send'} disabled={!problem || (!runs && !details.trim())} onClick={send}>
            {urgent ? tx('Get help now', 'Pedir ayuda ya') : tx('Send to Keani', 'Enviar a Keani')}
          </Button>
        </div>
      )}

      {sent?.urgent && (
        <div className={s.handled} aria-live="polite">
          <h3 className={s.heading}>{tx('I’m on it.', 'Ya estoy en eso.')}</h3>
          <ol className={s.checklist}>
            {sent.actions.map((action, i) => (
              <li key={action} data-done={i < ticked}>
                <span className={s.tick} aria-hidden="true">{i < ticked && <Icon name="check" size={13} stroke={2.6} />}</span>
                {i === sent.actions.length - 1 ? (
                  <span>{tx('Keani’s been texted and notified', 'Ya le escribí y avisé a Keani')} <span className={s.at}>{clock(sent.at)}</span></span>
                ) : <span>{action}</span>}
              </li>
            ))}
          </ol>
          {ticked >= sent.actions.length && (
            <div className={s.callback}>
              <Icon name="phone" size={19} />
              <p>{tx('He’ll call you back as soon as he can, any hour. You’re covered until then.', 'Te llama en cuanto pueda, a cualquier hora. Mientras, estás cubierto.')}</p>
            </div>
          )}
        </div>
      )}

      {sent && !sent.urgent && (
        <div className={s.handled} aria-live="polite">
          <div className={s.callback}>
            <Icon name="check" size={19} stroke={2.2} />
            <p>{runs
              ? tx('Passed on to Keani. He answers in business hours (Mon–Fri, 9am–6pm).', 'Se lo pasé a Keani. Contesta en horario de oficina (lun–vie, 9am–6pm).')
              : tx('Sent. It’s in Keani’s client list now, with answers in business hours (Mon–Fri, 9am–6pm).', 'Enviado. Ya está en la lista de clientes de Keani; las respuestas llegan en horario de oficina (lun–vie, 9am–6pm).')}</p>
          </div>
        </div>
      )}

      {openTickets.length > 0 && (
        <div className={s.tickets}>
          <h3 className="p-section-title">{tx('Open with Keani', 'Pendientes con Keani')}</h3>
          <ul className="p-list">
            {openTickets.map((t) => (
              <li key={t.id} className={s.ticket}>
                <div className={s.ticketMain}>
                  <p className={s.ticketText}>{t.text}</p>
                  <p className={s.ticketMeta}>{t.urgent ? tx('Urgent · ', 'Urgente · ') : ''}{timeLabel(t.at)}</p>
                </div>
                <span className={`p-badge ${TICKET_STATUS[t.status].tone}`}>{tx(TICKET_STATUS[t.status].label, TICKET_STATUS[t.status].es)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
