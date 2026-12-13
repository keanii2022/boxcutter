'use client';

import { useId, useState } from 'react';
import { Icon } from '../Icon';
import { haptic } from '../ui';
import {
  customKind, groupName, IDEA_KIND, isSoloKind, kindName, KINDS, MAX_KINDS, PERSONAL_KIND, POPULAR, searchKinds, type Kind,
} from '@/lib/portal/kinds';
import { useLang } from '@/lib/portal/lang';
import styles from './Welcome.module.css';

const popular = POPULAR.map((label) => KINDS.find((k) => k.label === label)!);

/** Pick every kind of work that fits: search a long list, use their own words, or say there's no business yet. */
export function KindPicker({ value, onChange }: { value: Kind[]; onChange: (kinds: Kind[]) => void }) {
  const [query, setQuery] = useState('');
  const { tx } = useLang();
  const labelId = useId();
  const typed = query.trim();
  const has = (kind: Kind) => value.some((v) => v.label.toLowerCase() === kind.label.toLowerCase());
  const matches = searchKinds(typed, 6 + value.length).filter((k) => !has(k)).slice(0, 6);
  const exact = [...matches, ...value].some((k) => [k.label, kindName(k)].some((name) => name.toLowerCase() === typed.toLowerCase()));
  const solo = value.some(isSoloKind);
  const full = value.length >= MAX_KINDS;

  const pick = (kind: Kind) => {
    haptic(10);
    setQuery('');
    if (has(kind)) return;
    onChange(isSoloKind(kind) ? [kind] : [...value.filter((v) => !isSoloKind(v)), kind]);
  };
  const drop = (kind: Kind) => {
    haptic(10);
    onChange(value.filter((v) => v.label !== kind.label));
  };

  return (
    <div className={styles.field} role="group" aria-labelledby={labelId}>
      <span id={labelId} className={styles.fieldLabel}>
        {tx('What kind of work?', '¿Qué tipo de trabajo?')}
        <span className={styles.fieldHint}>{tx('Pick all that fit', 'Elige todos los que apliquen')}</span>
      </span>

      {value.length > 0 && (
        <ul className={styles.kindChosen} aria-label={tx('Picked', 'Elegidos')}>
          {value.map((k) => (
            <li key={k.label}>
              <button
                type="button"
                className={styles.kindChip}
                onClick={() => drop(k)}
                aria-label={tx(`Remove ${kindName(k)}`, `Quitar ${kindName(k)}`)}
              >
                <Icon name="check" size={15} />
                <span>{kindName(k)}</span>
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!solo && !full && (
        <>
          <div className={styles.kindSearch}>
            <Icon name="search" size={17} />
            <input
              className="p-field"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={value.length
                ? tx('Add another, or type your own', 'Agrega otro, o escribe el tuyo')
                : tx('Start typing: bakery, dog walker, DJ…', 'Empieza a escribir: panadería, paseo de perros, DJ…')}
              autoCapitalize="none"
              autoComplete="off"
              enterKeyHint="done"
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !typed) return;
                e.preventDefault();
                pick(matches[0] ?? customKind(typed));
              }}
            />
          </div>
          {typed ? (
            <ul className={styles.kindResults}>
              {matches.map((k) => (
                <li key={k.label}>
                  <button type="button" className={styles.kindResult} onClick={() => pick(k)}>
                    <span>{kindName(k)}</span>
                    <span className={styles.kindGroup}>{groupName(k.group)}</span>
                  </button>
                </li>
              ))}
              {!exact && (
                <li>
                  <button type="button" className={styles.kindResult} onClick={() => pick(customKind(typed))}>
                    <span>{tx('Use', 'Usar')} &ldquo;{typed}&rdquo;</span>
                    <span className={styles.kindGroup}>{tx('Your words', 'Tus palabras')}</span>
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <div className={styles.trades}>
              {popular.filter((k) => !has(k)).map((k) => (
                <button key={k.label} type="button" className={`p-chip ${styles.trade}`} onClick={() => pick(k)}>{kindName(k)}</button>
              ))}
              {value.length === 0 && [IDEA_KIND, PERSONAL_KIND].map((k) => (
                <button key={k.label} type="button" className={`p-chip ${styles.trade} ${styles.idea}`} onClick={() => pick(k)}>
                  <Icon name={k === IDEA_KIND ? 'sparkle' : 'user'} size={14} />{kindName(k)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
