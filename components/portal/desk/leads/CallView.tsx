'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, IconButton, haptic, timeLabel, useToast } from '@/components/portal/ui';
import { usePortal } from '@/lib/portal/store';
import type { Lead } from '@/lib/portal/types';
import { PICKER_ORDER, STATUS_META, atClock, clockWord, dayWord, firstName, isDue, statusLabel, useLeadActions, walkthroughSlots } from './leadLogic';
import { useLang } from '@/lib/portal/lang';
import { JacquesHint, StatusPill, telHref } from './LeadBits';
import s from './leads.module.css';

type Panel = 'none' | 'status' | 'walkthrough';

/** "On the call": large script to read out loud, then one tap to say how it went. */
export function CallView({ lead, startWithPicker, onClose, onNotInterested }: {
  lead: Lead;
  startWithPicker: boolean;
  onClose: () => void;
  /** The list flicks the card away and offers Undo. */
  onNotInterested: (lead: Lead) => void;
}) {
  const { state } = usePortal();
  const { setStatus, bookWalkthrough, draftEmail, restore, setNote } = useLeadActions();
  const toast = useToast();
  const { tx } = useLang();
  const [panel, setPanel] = useState<Panel>(startWithPicker ? 'status' : 'none');
  const [closing, setClosing] = useState(false);
  const [winning, setWinning] = useState(false);
  const [slots] = useState(walkthroughSlots);
  const [slot, setSlot] = useState(slots[0]);
  const [note, setNoteText] = useState(lead.note ?? '');
  const pickerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const gmailConnected = state.connections.some((c) => c.account === 'gmail' && c.status === 'connected');
  const paragraphs = lead.callScript.split('\n\n');

  const close = () => {
    if (note !== (lead.note ?? '')) setNote(lead, note);
    setClosing(true);
    setTimeout(onClose, 260);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (panel !== 'none') setPanel('none');
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; clearTimeout(pickerTimer.current); };
  }, []);

  const pick = (status: (typeof PICKER_ORDER)[number]) => {
    haptic(14);
    if (note !== (lead.note ?? '')) setNote(lead, note);
    if (status === 'walkthrough') { setPanel('walkthrough'); return; }
    if (status === 'not-interested') { onNotInterested(lead); close(); return; }
    const result = setStatus(lead, status);
    if (status === 'won') {
      setPanel('none');
      setWinning(true);
      haptic(30);
      setTimeout(close, 1700);
      return;
    }
    toast(`${result.line}.`, { label: tx('Undo', 'Deshacer'), run: () => restore(result.before) });
    close();
  };

  const confirmWalkthrough = () => {
    haptic(14);
    const result = bookWalkthrough(lead, slot);
    toast(tx('Walkthrough set. Confirm is in Needs you.', 'Visita lista. La confirmación está en Te necesita.'), { label: tx('Undo', 'Deshacer'), run: () => restore(result.before, result.draftId) });
    close();
  };

  const email = () => {
    draftEmail(lead);
    toast(tx('Email is in Needs you for your OK.', 'El correo está en Te necesita, esperando tu OK.'));
  };

  const afterCall = () => {
    clearTimeout(pickerTimer.current);
    // Leaves time for the phone app to take over; when they come back, the picker is already up.
    pickerTimer.current = setTimeout(() => setPanel('status'), 700);
  };

  return createPortal(
    <div className={s.call} role="dialog" aria-modal="true" aria-label={tx(`Call ${lead.business}`, `Llamar a ${lead.business}`)} data-closing={closing}>
      <div className={s.callScroll}>
        <div className={s.callTop}>
          <IconButton icon="chevronDown" label={tx('Back to the list', 'Volver a la lista')} onClick={close} />
          <StatusPill lead={lead} />
        </div>
        <p className={s.callBiz}>{lead.business}</p>
        <h2 className={s.callName}>{lead.name}</h2>
        <p className={s.callSummary}>{lead.summary}</p>
        <div className={s.facts}>
          <span className={s.fact}><Icon name="clock" size={15} />{tx('Best time: ', 'Mejor hora: ')}{lead.bestTime}</span>
          <span className={s.fact}><Icon name="map" size={15} />{tx(`${lead.distanceMi} mi away`, `a ${lead.distanceMi} mi`)}</span>
          {lead.status === 'walkthrough' && lead.callBackOn && (
            <span className={s.fact}><Icon name="calendar" size={15} />{tx('Walkthrough', 'Visita')} {dayWord(lead.callBackOn)} {atClock(lead.callBackOn)}</span>
          )}
          {isDue(lead) && <span className={s.fact}><Icon name="repeat" size={15} />{tx('Call back today', 'Volver a llamar hoy')}</span>}
          {lead.statusAt && lead.status !== 'new' && <span className={s.fact}>{statusLabel(lead.status)} {timeLabel(lead.statusAt)}</span>}
        </div>

        <section className={s.script} aria-label={tx('Call script', 'Guion de llamada')}>
          <span className={s.scriptLabel}>{tx('Say this', 'Di esto')}</span>
          {paragraphs.map((p, i) =>
            /^(If|Si) /.test(p) ? <p key={i} className={s.ifLine}>{p}</p> : <p key={i} className={s.say}>{p}</p>,
          )}
        </section>

        <label className={s.note}>
          <Icon name="pen" size={17} />
          <input
            value={note}
            maxLength={120}
            placeholder={tx('One line to remember', 'Una línea para recordar')}
            aria-label={tx('Note about this lead', 'Nota sobre este cliente')}
            onChange={(e) => setNoteText(e.target.value)}
            onBlur={() => note !== (lead.note ?? '') && setNote(lead, note)}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </label>

        <div className={s.emailRow}>
          <Button variant="secondary" small icon="mail" onClick={email}>{tx('Draft an email instead', 'Mejor escribir un correo')}</Button>
        </div>
        {!gmailConnected && (
          <p className={s.connectLine}>
            {tx('Drafts go out from your own Gmail. ', 'Los borradores salen de tu propio Gmail. ')}
            <Link href="/portal/connect">{tx('Connect it', 'Conéctalo')}</Link>
            {tx(' when you’re ready.', ' cuando quieras.')}
          </p>
        )}

        {lead.status === 'voicemail'
          ? <JacquesHint id="followup">{tx('Jacques adds a follow-up text tonight after every voicemail.', 'Jacques manda un mensaje de seguimiento esa noche después de cada buzón de voz.')}</JacquesHint>
          : <JacquesHint id="prep">{tx('Jacques adds call prep: their reviews and recent posts, right on this page.', 'Jacques te prepara la llamada: sus reseñas y publicaciones recientes, aquí mismo.')}</JacquesHint>}
      </div>

      <div className={s.callBar}>
        <a className={s.bigCall} href={telHref(lead.phone)} onClick={() => { haptic(12); afterCall(); }}>
          <Icon name="phone" size={20} stroke={2} />
          {tx('Call', 'Llamar')} {lead.phone}
        </a>
        <button type="button" className={s.howBtn} onClick={() => { haptic(); setPanel('status'); }}>{tx('How’d it go?', '¿Cómo te fue?')}</button>
      </div>

      {panel !== 'none' && (
        <>
          <div className={s.pickerBackdrop} onClick={() => setPanel('none')} />
          <div className={s.picker} role="group" aria-label={panel === 'status' ? tx('How did the call go?', '¿Cómo te fue en la llamada?') : tx('Pick a walkthrough time', 'Elige la hora de la visita')}>
            <div className="p-sheet-grabber" />
            {panel === 'status' ? (
              <>
                <h3 className={s.pickerTitle}>{tx(`How’d it go with ${firstName(lead)}?`, `¿Cómo te fue con ${firstName(lead)}?`)}</h3>
                <div className={s.chips}>
                  {PICKER_ORDER.map((status, i) => {
                    const meta = STATUS_META[status];
                    return (
                      <button key={status} type="button" className={s.statusChip} data-tone={meta.tone} data-wide={status === 'won'} style={{ '--i': i } as CSSProperties} onClick={() => pick(status)}>
                        <Icon name={meta.icon} size={20} stroke={2} />
                        {statusLabel(status)}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <h3 className={s.pickerTitle}>{tx('When should you swing by?', '¿Cuándo pasas?')}</h3>
                <p className={s.slotSub}>{tx('I’d go with the first one. I’ll draft the confirm email.', 'Yo iría con la primera. Te escribo el correo de confirmación.')}</p>
                <div className={s.slots}>
                  {slots.map((iso, i) => (
                    <button key={iso} type="button" className={s.slot} aria-pressed={slot === iso} style={{ '--i': i } as CSSProperties} onClick={() => { haptic(); setSlot(iso); }}>
                      <span>{dayWord(iso).replace(/^./, (c) => c.toUpperCase())}, {clockWord(iso)}</span>
                      {slot === iso && <Icon name="check" size={18} stroke={2.2} />}
                    </button>
                  ))}
                </div>
                <Button block className={s.slotGo} icon="calendar" onClick={confirmWalkthrough}>{tx('Save it and draft the confirm', 'Guardar y escribir la confirmación')}</Button>
              </>
            )}
          </div>
        </>
      )}

      {winning && (
        <div className={s.win} role="status">
          <span className={s.winCheck}><Icon name="check" size={46} stroke={2.6} /></span>
          <p className={s.winText}>{tx(`${lead.business} is a win`, `${lead.business}, cliente ganado`)}</p>
          <p className={s.winSub}>{tx('Nice work. I added it to what got done today.', 'Buen trabajo. Lo agregué a lo que se hizo hoy.')}</p>
        </div>
      )}
    </div>,
    document.querySelector('.p-app') ?? document.body,
  );
}
