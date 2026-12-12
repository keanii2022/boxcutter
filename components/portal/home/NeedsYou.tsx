'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { Draft } from '@/lib/portal/types';
import { Icon } from '../Icon';
import { Button, Sheet, haptic, useToast } from '../ui';
import { DraftCard, kindLabel, type DraftAction } from './DraftCard';
import { both, useLang } from '@/lib/portal/lang';
import styles from './Home.module.css';

const SHOW_FIRST = 2;

// Long enough for the fly-out and the stack closing up (see DraftCard.module.css).
const LEAVE_MS = 700;

const lowerFirst = (s: string) => (s.startsWith('Your ') ? `your ${s.slice(5)}` : s.startsWith('Tu ') ? `tu ${s.slice(3)}` : s);

export function NeedsYou() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  // Cards stay mounted while they animate out, even though the store already moved them on.
  const [leaving, setLeaving] = useState<Record<string, DraftAction>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Two at a time keeps Home short; the rest wait behind one quiet row.
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);

  const shown = state.drafts.filter((d) => d.status === 'waiting' || leaving[d.id]);

  const forget = (id: string) => {
    clearTimeout(timers.current[id]);
    setLeaving((l) => {
      const rest = { ...l };
      delete rest[id];
      return rest;
    });
  };

  const act = (draft: Draft, action: DraftAction) => {
    const activityId = newId();
    const to = lowerFirst(draft.to);
    const what = `${kindLabel(draft.kind, 'en').toLowerCase()} to ${to}`;
    const que = `${kindLabel(draft.kind, 'es').toLowerCase()} para ${to}`;
    update((s) => ({
      ...s,
      drafts: s.drafts.map((d) => (d.id === draft.id ? { ...d, status: action === 'approve' ? 'approved' : 'skipped' } : d)),
      activity: action === 'approve'
        ? [{ id: activityId, at: nowIso(), kind: s.paused ? 'system' : 'sent', text: s.paused ? both(`Approved: ${what}. Goes out when you resume.`, `Aprobado: ${que}. Sale cuando reanudes a Jack.`) : both(`Sent: ${what}`, `Enviado: ${que}`) }, ...s.activity]
        : s.activity,
    }));

    setLeaving((l) => ({ ...l, [draft.id]: action }));
    clearTimeout(timers.current[draft.id]);
    timers.current[draft.id] = setTimeout(() => forget(draft.id), LEAVE_MS);

    const text = action === 'skip' ? tx('Skipped. I won’t send it.', 'Omitido. No lo voy a enviar.') : state.paused ? tx('Approved. It goes out when you resume.', 'Aprobado. Sale cuando me reanudes.') : tx(`Sent to ${to}.`, `Enviado a ${to}.`);
    toast(text, {
      label: tx('Undo', 'Deshacer'),
      run: () => {
        forget(draft.id);
        update((s) => ({
          ...s,
          drafts: s.drafts.map((d) => (d.id === draft.id ? { ...d, status: 'waiting' } : d)),
          activity: s.activity.filter((a) => a.id !== activityId),
        }));
      },
    });
  };

  const closeEdit = useCallback(() => setEditing(null), []);

  const saveEdit = () => {
    if (!editing) return;
    const body = editing.text.trim();
    if (body) update((s) => ({ ...s, drafts: s.drafts.map((d) => (d.id === editing.id ? { ...d, body } : d)) }));
    setEditing(null);
    toast(tx('Saved your changes.', 'Se guardaron tus cambios.'));
  };

  return (
    <>
      {shown.length === 0 ? (
        <div className={`p-card ${styles.caughtUp}`}>
          <span className={`p-empty-icon ${styles.caughtUpIcon}`}><Icon name="check" size={26} stroke={2.4} /></span>
          <p className={styles.caughtUpTitle}>{tx('You’re all caught up.', 'Estás al día.')}</p>
          <p className="p-small">{tx('Anything I write waits here for your OK.', 'Todo lo que escribo espera aquí tu OK.')}</p>
        </div>
      ) : (
        <div>
          {(showAll ? shown : shown.slice(0, SHOW_FIRST)).map((d) => (
            <DraftCard
              key={d.id}
              draft={d}
              leaving={leaving[d.id]}
              onAct={(action) => act(d, action)}
              onEdit={() => setEditing({ id: d.id, text: d.body })}
            />
          ))}
          {!showAll && shown.length > SHOW_FIRST && (
            <button type="button" className={styles.moreDrafts} onClick={() => { haptic(); setShowAll(true); }}>
              {tx(`${shown.length - SHOW_FIRST} more waiting for your OK`, shown.length - SHOW_FIRST === 1 ? '1 más espera tu OK' : `${shown.length - SHOW_FIRST} más esperan tu OK`)}<Icon name="chevronDown" size={16} />
            </button>
          )}
          <p className={styles.swipeHint}>{tx('Tap Approve when it looks right. Swipe left to skip.', 'Toca Aprobar cuando se vea bien. Desliza a la izquierda para omitir.')}</p>
        </div>
      )}

      {/* Portaled out of .p-screen: its z-index stacking context would put the sheet under the tab bar. */}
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
