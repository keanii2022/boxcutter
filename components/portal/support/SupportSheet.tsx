'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet, Switch, haptic, timeLabel } from '../ui';
import { accountInfo } from '@/lib/portal/catalog';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { AccountId, SupportTicket } from '@/lib/portal/types';
import s from './SupportSheet.module.css';

type Problem = 'wrong-sent' | 'wrong-people' | 'hacked' | 'question';

const PROBLEMS: { id: Problem; label: string }[] = [
  { id: 'wrong-sent', label: 'Something wrong went out' },
  { id: 'wrong-people', label: 'He’s messaging the wrong people' },
  { id: 'hacked', label: 'An account looks hacked' },
  { id: 'question', label: 'Just a question' },
];

const TICK_MS = 750;

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const TICKET_STATUS: Record<SupportTicket['status'], { label: string; tone: string }> = {
  'waiting-keani': { label: 'Keani’s on it', tone: '' },
  open: { label: 'Passed on', tone: 'p-badge--quiet' },
  handled: { label: 'Handled', tone: 'p-badge--green' },
};

export function SupportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update, logActivity, logHistory, setPaused } = usePortal();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [details, setDetails] = useState('');
  const [account, setAccount] = useState<AccountId | null>(null);
  const [sent, setSent] = useState<SupportTicket | null>(null);
  const [ticked, setTicked] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [wasOpen, setWasOpen] = useState(open);

  // Each time the sheet opens it starts fresh at "What's going on?".
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setProblem(null);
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
    const label = PROBLEMS.find((p) => p.id === problem)!.label;
    const text = details.trim() ? `${label}: ${details.trim()}` : label;
    const at = nowIso();

    if (!urgent) {
      const ticket: SupportTicket = { id: newId(), at, text, urgent: false, actions: [], status: 'open' };
      update((st) => ({ ...st, support: [ticket, ...st.support] }));
      logHistory('you', `Asked Keani a question: ${label}`);
      setSent(ticket);
      return;
    }

    // Safety first: everything actually happens now; the checklist below just plays it back.
    const actions = ['Paused everything going out', 'Cancelled queued sends'];
    if (!state.paused) setPaused(true);
    logActivity('system', waitingDrafts > 0
      ? `Held ${waitingDrafts} waiting ${waitingDrafts === 1 ? 'draft' : 'drafts'}. Nothing goes out while Jack is paused.`
      : 'Nothing was queued. Nothing goes out while Jack is paused.');
    if (problem === 'hacked' && account) {
      const name = accountInfo(account).label;
      actions.push(`Disconnected ${name}`);
      update((st) => ({ ...st, connections: st.connections.map((c) => (c.account === account ? { ...c, status: 'revoked', at } : c)) }));
      logActivity('system', `Disconnected ${name} after a hacked-account report.`);
      logHistory('Jack', `Disconnected ${name}: you reported it looked hacked`);
    }
    actions.push('Texted and notified Keani');
    const ticket: SupportTicket = { id: newId(), at, text, urgent: true, actions, status: 'waiting-keani' };
    update((st) => ({ ...st, support: [ticket, ...st.support] }));
    logHistory('you', `Asked for urgent help: ${label}`);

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
    <Sheet open={open} onClose={onClose} title="Help, any time">
      <div className={s.pause} data-paused={state.paused}>
        <div className={s.pauseText}>
          <span className={s.pauseTitle}>
            <Icon name="pause" size={18} stroke={2} />
            {state.paused ? 'Jack is paused' : 'Pause Jack'}
          </span>
          <span className="p-small">{state.paused ? 'Nothing goes out until you turn this off.' : 'Stops everything going out, right away.'}</span>
        </div>
        <Switch on={state.paused} label="Pause Jack" onChange={setPaused} />
      </div>

      {!sent && (
        <div className={s.form}>
          <h3 className={s.heading}>What’s going on?</h3>
          <div className={s.problems} role="radiogroup" aria-label="What's going on?">
            {PROBLEMS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={problem === p.id} className={s.problem} onClick={() => pickProblem(p.id)}>
                <span className={s.radio} aria-hidden="true" />
                {p.label}
              </button>
            ))}
          </div>

          {problem === 'hacked' && connected.length > 0 && (
            <div className={s.accounts}>
              <p className="p-small">Which one? I’ll cut it off right away.</p>
              <div className={s.accountChips}>
                {connected.map((c) => (
                  <button key={c.account} type="button" className="p-chip" aria-pressed={account === c.account} onClick={() => { haptic(); setAccount(c.account); }}>
                    <Icon name={accountInfo(c.account).icon} size={16} />
                    {accountInfo(c.account).label}
                  </button>
                ))}
                <button type="button" className="p-chip" aria-pressed={account === null} onClick={() => { haptic(); setAccount(null); }}>Not sure</button>
              </div>
            </div>
          )}

          <textarea
            className={`p-field ${s.details}`}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Anything else? A name, a time, what you saw. (Optional)"
            aria-label="Details"
            rows={3}
          />

          {problem === 'question' && (
            <p className="p-small">Keani answers in business hours (Mon–Fri, 9am–6pm). I’ll pass this on now.</p>
          )}
          {urgent && (
            <p className="p-small">I’ll act right now and get Keani, any hour.</p>
          )}

          <Button block variant={urgent ? 'danger' : 'primary'} icon={urgent ? 'alert' : 'send'} disabled={!problem} onClick={send}>
            {urgent ? 'Get help now' : 'Send to Keani'}
          </Button>
        </div>
      )}

      {sent?.urgent && (
        <div className={s.handled} aria-live="polite">
          <h3 className={s.heading}>I’m on it.</h3>
          <ol className={s.checklist}>
            {sent.actions.map((action, i) => (
              <li key={action} data-done={i < ticked}>
                <span className={s.tick} aria-hidden="true">{i < ticked && <Icon name="check" size={13} stroke={2.6} />}</span>
                {action === 'Texted and notified Keani' ? (
                  <span>Keani’s been texted and notified <span className={s.at}>{clock(sent.at)}</span></span>
                ) : <span>{action}</span>}
              </li>
            ))}
          </ol>
          {ticked >= sent.actions.length && (
            <div className={s.callback}>
              <Icon name="phone" size={19} />
              <p>He’ll call you back as soon as he can, any hour. You’re covered until then.</p>
            </div>
          )}
        </div>
      )}

      {sent && !sent.urgent && (
        <div className={s.handled} aria-live="polite">
          <div className={s.callback}>
            <Icon name="check" size={19} stroke={2.2} />
            <p>Passed on to Keani. He answers in business hours (Mon–Fri, 9am–6pm).</p>
          </div>
        </div>
      )}

      {openTickets.length > 0 && (
        <div className={s.tickets}>
          <h3 className="p-section-title">Open with Keani</h3>
          <ul className="p-list">
            {openTickets.map((t) => (
              <li key={t.id} className={s.ticket}>
                <div className={s.ticketMain}>
                  <p className={s.ticketText}>{t.text}</p>
                  <p className={s.ticketMeta}>{t.urgent ? 'Urgent · ' : ''}{timeLabel(t.at)}</p>
                </div>
                <span className={`p-badge ${TICKET_STATUS[t.status].tone}`}>{TICKET_STATUS[t.status].label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
