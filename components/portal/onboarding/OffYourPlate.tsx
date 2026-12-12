'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { StepProps } from './steps';
import { Button, PickTile, haptic } from '../ui';
import { Icon } from '../Icon';
import { tasksFor } from '@/lib/portal/catalog';
import { tr, useLang } from '@/lib/portal/lang';
import type { Goal, GoalPick, IconName, TaskId } from '@/lib/portal/types';
import styles from './OffYourPlate.module.css';

const goals = (): { id: Goal; icon: IconName; title: string; line: string }[] => [
  { id: 'money', icon: 'trendUp', title: tr('More money', 'Más dinero'), line: tr('More customers, more jobs', 'Más clientes, más trabajos') },
  { id: 'time', icon: 'hourglass', title: tr('More time', 'Más tiempo'), line: tr('Less busywork, more evenings back', 'Menos trabajo pesado, más tardes libres') },
];

const slot = (i: number) => ({ '--i': i }) as CSSProperties;

// Long enough for the chosen card's pop to land before the picker slides in.
const PICK_DELAY_MS = 280;

export function OffYourPlate({ ob, set, next }: StepProps) {
  const { tx } = useLang();
  const [phase, setPhase] = useState<'goal' | 'pick'>(ob.goal ? 'pick' : 'goal');
  const [choosing, setChoosing] = useState<GoalPick | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const chooseGoal = (goal: GoalPick) => {
    if (choosing) return;
    haptic(12);
    setChoosing(goal);
    set({ goal });
    timer.current = setTimeout(() => {
      setChoosing(null);
      setPhase('pick');
      window.scrollTo({ top: 0 });
    }, PICK_DELAY_MS);
  };

  if (phase === 'goal') {
    return (
      <div key="goal" className={styles.phase}>
        <span className={`p-eyebrow ${styles.rise}`} style={slot(0)}>{tx('One quick question', 'Una pregunta rápida')}</span>
        <h1 className={`p-title ${styles.title} ${styles.rise}`} style={slot(1)}>{tx('What do you want more of?', '¿De qué quieres más?')}</h1>
        <p className={`${styles.sub} ${styles.rise}`} style={slot(2)}>{tx('Pick one. I’ll start with the work that gets you there.', 'Elige una. Empiezo con el trabajo que te lleva ahí.')}</p>
        <div className={styles.goals}>
          {goals().map((g, n) => (
            <button
              key={g.id}
              type="button"
              className={`${styles.goal} ${styles.rise}`}
              style={slot(3 + n)}
              aria-pressed={(choosing ?? ob.goal) === g.id}
              data-choosing={choosing === g.id || undefined}
              onClick={() => chooseGoal(g.id)}
            >
              <span className={styles.goalIcon}><Icon name={g.icon} size={30} /></span>
              <span className={styles.goalText}>
                <span className={styles.goalTitle}>{g.title}</span>
                <span className={styles.goalLine}>{g.line}</span>
              </span>
              <span className={styles.goalArrow}><Icon name="arrowRight" size={20} /></span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`${styles.both} ${styles.rise}`}
          style={slot(5)}
          data-choosing={choosing === 'both' || undefined}
          onClick={() => chooseGoal('both')}
        >
          {tx('Honestly, both', 'La verdad, las dos')}
        </button>
      </div>
    );
  }

  return <Picker ob={ob} set={set} next={next} onChangeGoal={() => setPhase('goal')} />;
}

function Picker({ ob, set, next, onChangeGoal }: Pick<StepProps, 'ob' | 'set' | 'next'> & { onChangeGoal: () => void }) {
  const { tx } = useLang();
  const goal = ob.goal ?? 'money';
  const lead: Goal = goal === 'both' ? 'money' : goal;
  const tasks = tasksFor(lead);
  const firstOther = tasks.findIndex((t) => t.goal !== lead);
  const groups = goal === 'both'
    ? [
      { title: tx('For more money', 'Para más dinero'), items: tasks.slice(0, firstOther) },
      { title: tx('For more time', 'Para más tiempo'), items: tasks.slice(firstOther) },
    ]
    : [
      { title: goal === 'money' ? tx('Best for more money', 'Lo mejor para más dinero') : tx('Best for more time', 'Lo mejor para más tiempo'), items: tasks.slice(0, firstOther) },
      { title: tx('Also handy', 'También útil'), items: tasks.slice(firstOther) },
    ];
  const count = ob.tasks.length;
  const goalLabel = goal === 'both' ? tx('More money and time', 'Más dinero y tiempo') : goals().find((g) => g.id === goal)!.title;

  const toggle = (id: TaskId) =>
    set({ tasks: ob.tasks.includes(id) ? ob.tasks.filter((t) => t !== id) : [...ob.tasks, id] });

  let tile = 0;

  return (
    <div key="pick" className={styles.phase}>
      <button type="button" className={`${styles.change} ${styles.rise}`} style={slot(0)} onClick={onChangeGoal}>
        <Icon name={goal === 'money' ? 'trendUp' : goal === 'time' ? 'hourglass' : 'sparkle'} size={15} />
        {goalLabel}
        <span className={styles.changeHint}>{tx('Change', 'Cambiar')}</span>
      </button>
      <h1 className={`p-title ${styles.title} ${styles.rise}`} style={slot(1)}>{tx('Pick what you want off your plate', 'Elige lo que quieres quitarte de encima')}</h1>
      <p className={`${styles.sub} ${styles.rise}`} style={slot(2)}>{tx('Tap as many as you like. You can change these later.', 'Toca todas las que quieras. Las puedes cambiar después.')}</p>

      {groups.map((group) => (
        <section key={group.title} className={styles.group} aria-label={group.title}>
          <h2 className={`${styles.groupTitle} ${styles.rise}`} style={slot(3 + tile * 0.5)}>{group.title}</h2>
          <div className={styles.grid}>
            {group.items.map((t) => (
              <div key={t.id} className={styles.tile} style={slot(3 + 0.5 * tile++)}>
                <PickTile icon={t.icon} label={t.label} line={t.line} picked={ob.tasks.includes(t.id)} onToggle={() => toggle(t.id)} />
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="p-step-footer">
        <Button block onClick={next} disabled={count === 0}>
          {count === 0 ? tx('Pick at least one', 'Elige al menos una') : (
            <>{tx('Continue with', 'Seguir con')} <span key={count} className={styles.count}>{count}</span></>
          )}
        </Button>
      </div>
    </div>
  );
}
