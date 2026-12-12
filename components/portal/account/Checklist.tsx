'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../Icon';
import { Section, haptic, useToast } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { useLang } from '@/lib/portal/lang';
import type { ChecklistTask } from '@/lib/portal/types';
import { isMorningTask } from './checklistMatch';
import styles from './Account.module.css';

// Long enough to see the check pop before the task slides down to "Done".
const SETTLE_MS = 420;

export function Checklist({ onMorning }: { onMorning: () => void }) {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const [settling, setSettling] = useState<string[]>([]);

  if (state.checklist.length === 0) return null;

  const setDone = (id: string, done: boolean) =>
    update((s) => ({ ...s, checklist: s.checklist.map((t) => (t.id === id ? { ...t, done } : t)) }));

  const tick = (task: ChecklistTask) => {
    haptic(14);
    setSettling((ids) => [...ids, task.id]);
    setTimeout(() => {
      setDone(task.id, true);
      setSettling((ids) => ids.filter((id) => id !== task.id));
      toast(tx(`Done: ${task.title}`, `Listo: ${task.title}`), { label: tx('Undo', 'Deshacer'), run: () => setDone(task.id, false) });
    }, SETTLE_MS);
  };

  const open = state.checklist.filter((t) => !t.done);
  const done = state.checklist.filter((t) => t.done);

  return (
    <Section title={tx('From Keani', 'De Keani')}>
      <p className={styles.keaniWho}>{tx('Keani is your BoxCutter contact: sets Jack up and checks his work.', 'Keani es tu contacto en BoxCutter: prepara a Jack y revisa su trabajo.')}</p>
      {open.length > 0 ? (
        <ul className={`p-list ${styles.tasks}`}>
          {open.map((task, i) => (
            <TaskRow key={task.id} task={task} index={i} checked={settling.includes(task.id)} onCheck={() => tick(task)} onMorning={onMorning} />
          ))}
        </ul>
      ) : (
        <p className={styles.caughtUp}><Icon name="check" size={16} stroke={2.2} /> {tx('All caught up. Keani will add more when there’s something for you.', 'Todo al día. Keani agrega más cuando haya algo para ti.')}</p>
      )}

      {done.length > 0 && (
        <>
          <h3 className={styles.doneTitle}>{tx('Done', 'Listo')}</h3>
          <ul className={`p-list ${styles.tasks} ${styles.tasksDone}`}>
            {done.map((task, i) => (
              <TaskRow key={task.id} task={task} index={i} checked onCheck={() => setDone(task.id, false)} onMorning={onMorning} />
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function TaskRow({ task, index, checked, onCheck, onMorning }: { task: ChecklistTask; index: number; checked: boolean; onCheck: () => void; onMorning: () => void }) {
  const { tx } = useLang();
  const body = (
    <>
      <span className={styles.taskTitle}>{task.title}</span>
      {!task.done && <span className={styles.taskDetail}>{task.detail}</span>}
    </>
  );
  // The morning task points back at this screen, so it opens the time picker instead of navigating.
  const main = isMorningTask(task) ? (
    <button type="button" className={styles.taskMain} onClick={() => { haptic(); onMorning(); }}>{body}</button>
  ) : task.href ? (
    <Link className={styles.taskMain} href={task.href} onClick={() => haptic()}>{body}</Link>
  ) : (
    <span className={styles.taskMain}>{body}</span>
  );

  return (
    <li className={styles.task} style={{ animationDelay: `${index * 50}ms` }}>
      <button
        type="button"
        className={styles.check}
        data-checked={checked}
        aria-pressed={checked}
        aria-label={task.done ? tx(`Mark "${task.title}" not done`, `Marcar “${task.title}” como pendiente`) : tx(`Mark "${task.title}" done`, `Marcar “${task.title}” como listo`)}
        onClick={onCheck}
      >
        {checked && <Icon name="check" size={14} stroke={2.6} />}
      </button>
      {main}
      {!task.done && (task.href || isMorningTask(task)) && <Icon name="chevronRight" size={17} className={styles.taskChevron} />}
    </li>
  );
}
