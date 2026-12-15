'use client';

import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import type { JackItem, SlotHold } from '@/lib/jackWork/types';
import type { JackWorkAction, JackWorkResult } from '@/lib/portal/jackWork';
import type { Draft } from '@/lib/portal/types';
import { useLang } from '@/lib/portal/lang';
import { Icon } from '../Icon';
import { Button, Row, Sheet, haptic, useToast } from '../ui';
import { DraftCard, type DraftAction } from './DraftCard';
import styles from './Home.module.css';

const SHOW_FIRST = 2;

// Jack's real cards use the same card as the sample; only email is live so far.
const asCard = (item: JackItem): Draft => ({
  id: item.id,
  kind: 'email',
  to: item.toName,
  channel: 'gmail',
  subject: item.subject || undefined,
  body: item.body,
  why: item.why,
  createdAt: new Date(item.createdAt).toISOString(),
  status: 'waiting',
});

const clock = (at: number | null) => (at ? new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** Needs you for a real owner: Jack's drafts from the server, the outbox with its cancel window, and today's sends. */
export function LiveNeedsYou({ items, act }: { items: JackItem[]; act: (action: JackWorkAction, id: string, body?: string) => Promise<JackWorkResult> }) {
  const toast = useToast();
  const { tx } = useLang();
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const waiting = items.filter((i) => i.status === 'waiting');
  const outbox = items.filter((i) => i.status === 'queued' || i.status === 'sending').sort((a, b) => (a.sendAt ?? 0) - (b.sendAt ?? 0));
  const done = items.filter((i) => i.status === 'sent' || i.status === 'blocked').sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);

  const failed = (result: JackWorkResult) => {
    if (result.ok) return false;
    toast(result.reason === 'empty'
      ? tx('Write the message first: tap Edit.', 'Escribe el mensaje primero: toca Editar.')
      : result.reason === 'offline'
        ? tx('You’re offline. Try again in a moment.', 'Estás sin conexión. Intenta de nuevo en un momento.')
        : tx('That one already changed. Here’s the latest.', 'Eso ya cambió. Aquí está lo más reciente.'));
    return true;
  };

  const cancel = async (item: JackItem) => {
    setBusy(item.id);
    const result = await act('cancel', item.id);
    setBusy(null);
    if (failed(result)) return;
    toast(tx('Canceled. It’s back here for you.', 'Cancelado. Volvió aquí para ti.'));
  };

  const onAct = async (item: JackItem, action: DraftAction) => {
    setBusy(item.id);
    const result = await act(action, item.id);
    setBusy(null);
    if (failed(result) || !result.ok) return;
    if (action === 'skip') return toast(tx('Skipped. I won’t send it.', 'Omitido. No lo voy a enviar.'));
    if (result.item.status === 'blocked') return toast(result.item.note ?? tx('I stopped this one.', 'Detuve este.'));
    toast(result.item.note ?? tx('Approved. Goes out in 5 minutes.', 'Aprobado. Sale en 5 minutos.'), { label: tx('Cancel', 'Cancelar'), run: () => { void cancel(result.item); } });
  };

  const holdNote = ({ outcome, labels: { en, es } }: SlotHold) =>
    outcome === 'held'
      ? tx(`Held ${en} on your calendar.`, `Aparté ${es} en tu calendario.`)
      : outcome === 'taken'
        ? tx(`${en} got booked before I could hold it.`, `${es} ya estaba ocupado cuando fui a apartarlo.`)
        : tx(`Couldn’t hold ${en}. Add it yourself.`, `No pude apartar ${es}. Agrégalo tú.`);

  const closeEdit = useCallback(() => setEditing(null), []);
  const saveEdit = async () => {
    if (!editing) return;
    const body = editing.text.trim();
    setEditing(null);
    if (!body) return;
    if (!failed(await act('edit', editing.id, body))) toast(tx('Saved your changes.', 'Se guardaron tus cambios.'));
  };

  return (
    <>
      {waiting.length === 0 ? (
        <div className={`p-card ${styles.caughtUp}`}>
          <span className={`p-empty-icon ${styles.caughtUpIcon}`}><Icon name="check" size={26} stroke={2.4} /></span>
          <p className={styles.caughtUpTitle}>{tx('You’re all caught up.', 'Estás al día.')}</p>
          <p className="p-small">{tx('Anything I write waits here for your OK.', 'Todo lo que escribo espera aquí tu OK.')}</p>
        </div>
      ) : (
        <div aria-busy={busy !== null}>
          {(showAll ? waiting : waiting.slice(0, SHOW_FIRST)).map((item) => (
            <DraftCard key={item.id} draft={asCard(item)} onAct={(action) => onAct(item, action)} onEdit={() => setEditing({ id: item.id, text: item.body })} />
          ))}
          {!showAll && waiting.length > SHOW_FIRST && (
            <button type="button" className={styles.moreDrafts} onClick={() => { haptic(); setShowAll(true); }}>
              {tx(`${waiting.length - SHOW_FIRST} more waiting for your OK`, waiting.length - SHOW_FIRST === 1 ? '1 más espera tu OK' : `${waiting.length - SHOW_FIRST} más esperan tu OK`)}<Icon name="chevronDown" size={16} />
            </button>
          )}
          <p className={styles.swipeHint}>{tx('Tap Approve when it looks right. Swipe left to skip.', 'Toca Aprobar cuando se vea bien. Desliza a la izquierda para omitir.')}</p>
        </div>
      )}

      {(outbox.length > 0 || done.length > 0) && (
        <div className={`p-list ${styles.outbox}`}>
          {outbox.map((item) => (
            <Row
              key={item.id}
              icon="hourglass"
              title={tx(`To ${item.toName}`, `Para ${item.toName}`)}
              sub={item.status === 'sending' ? tx('Sending now', 'Enviando ahora') : tx(`Goes out at ${clock(item.sendAt)}`, `Sale a las ${clock(item.sendAt)}`)}
              end={item.status === 'queued' ? <Button small variant="secondary" disabled={busy === item.id} onClick={() => cancel(item)}>{tx('Cancel', 'Cancelar')}</Button> : undefined}
            />
          ))}
          {done.map((item) => (
            <Row
              key={item.id}
              icon={item.status === 'sent' ? 'send' : 'alert'}
              title={item.status === 'sent' ? tx(`Sent to ${item.toName}`, `Enviado a ${item.toName}`) : tx(`Stopped: to ${item.toName}`, `Detenido: para ${item.toName}`)}
              sub={item.status === 'sent' ? [clock(item.sentAt), ...(item.holds ?? []).map(holdNote)].join(' · ') : item.note ?? ''}
            />
          ))}
        </div>
      )}

      {createPortal(
        <Sheet open={!!editing} onClose={closeEdit} title={tx('Edit the message', 'Edita el mensaje')}>
          <p className="p-small">{tx('Change anything you like. I’ll send it word for word.', 'Cambia lo que quieras. Lo envío tal cual.')}</p>
          <textarea
            className={`p-field ${styles.editField}`}
            aria-label={tx('Message', 'Mensaje')}
            value={editing?.text ?? ''}
            onChange={(e) => setEditing((ed) => (ed ? { ...ed, text: e.target.value } : ed))}
            rows={7}
          />
          <div className={styles.editActions}>
            <Button variant="secondary" onClick={closeEdit}>{tx('Cancel', 'Cancelar')}</Button>
            <Button onClick={saveEdit} disabled={!editing?.text.trim()}>{tx('Save', 'Guardar')}</Button>
          </div>
        </Sheet>,
        document.querySelector('.p-app') ?? document.body,
      )}
    </>
  );
}
