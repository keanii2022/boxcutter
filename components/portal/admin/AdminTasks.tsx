'use client';

import { useState } from 'react';
import { Button, Chip, IconButton, Row, Section, useToast } from '../ui';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { localeOf, useLang } from '@/lib/portal/lang';
import { addTask, removeTask } from '@/lib/portal/admin';
import s from './Admin.module.css';

const morningLabel = (hhmm: string) =>
  new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

/** Tasks Keani hands the client; they land on the client's "From Keani" checklist in Account. */
export function AdminTasks() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');

  const presets = [
    {
      title: tx('Connect QuickBooks', 'Conecta QuickBooks'),
      detail: tx('So Jack can see your invoices and who still owes you.', 'Para que Jack vea tus facturas y quién te debe.'),
      href: '/portal/connect',
    },
    {
      title: tx('Approve your morning time', 'Aprueba tu hora de la mañana'),
      detail: tx(`Jack checks in at ${morningLabel(state.onboarding.morningAt)}. Change it anytime.`, `Jack te manda el resumen a las ${morningLabel(state.onboarding.morningAt)}. Cámbialo cuando quieras.`),
      href: '/portal/account',
    },
  ];
  const assigned = (t: string) => state.checklist.some((task) => !task.done && task.title === t);
  const done = state.checklist.filter((t) => t.done).length;

  const assign = (task: { title: string; detail: string; href?: string }) => {
    update((st) => addTask(st, task, { id: newId, at: nowIso() }));
    toast(tx(`Added: ${task.title.trim()}`, `Agregado: ${task.title.trim()}`));
  };

  const addTyped = () => {
    if (!title.trim()) return;
    assign({ title, detail });
    setTitle('');
    setDetail('');
  };

  return (
    <Section title={tx('Their checklist', 'Su lista')} action={state.checklist.length > 0 && <span className={s.count}>{tx(`${done} of ${state.checklist.length} done`, `${done} de ${state.checklist.length} listas`)}</span>}>
      {state.checklist.length > 0 ? (
        <div className="p-list">
          {state.checklist.map((task) => (
            <Row
              key={task.id}
              icon={task.done ? 'check' : 'clock'}
              title={task.title}
              sub={task.done ? tx('Done', 'Listo') : task.detail}
              end={<IconButton icon="trash" label={tx(`Remove "${task.title}"`, `Quitar “${task.title}”`)} onClick={() => update((st) => removeTask(st, task.id))} />}
            />
          ))}
        </div>
      ) : (
        <p className={s.quiet}>{tx('Nothing on their list yet.', 'Todavía no hay nada en su lista.')}</p>
      )}

      <div className={s.presets}>
        {presets.map((preset) => (
          <Chip key={preset.href} picked={assigned(preset.title)} onClick={() => { if (!assigned(preset.title)) assign(preset); }}>
            {preset.title}
          </Chip>
        ))}
      </div>

      <form className={s.form} onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
        <input className="p-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx('Task, like “Send your logo”', 'Tarea, como “Manda tu logo”')} aria-label={tx('Task title', 'Título de la tarea')} />
        <input className="p-field" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder={tx('One line on why (optional)', 'Una línea del porqué (opcional)')} aria-label={tx('Task detail', 'Detalle de la tarea')} />
        <Button type="submit" variant="secondary" icon="plus" disabled={!title.trim()}>{tx('Add to their list', 'Agregar a su lista')}</Button>
      </form>
    </Section>
  );
}
