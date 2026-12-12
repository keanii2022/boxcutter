'use client';

import { useId, useState } from 'react';
import { Icon } from '../Icon';
import { haptic } from '../ui';
import { customKind, groupName, IDEA_KIND, kindName, KINDS, POPULAR, searchKinds, type Kind } from '@/lib/portal/kinds';
import { useLang } from '@/lib/portal/lang';
import styles from './Welcome.module.css';

const popular = POPULAR.map((label) => KINDS.find((k) => k.label === label)!);

/** Type to search a long list of kinds of work; their own words or "just an idea" work too. */
export function KindPicker({ value, onChange }: { value?: Kind; onChange: (kind: Kind | undefined) => void }) {
  const [query, setQuery] = useState('');
  const { tx } = useLang();
  const labelId = useId();
  const typed = query.trim();
  const matches = searchKinds(typed);
  const exact = matches.some((k) => [k.label, kindName(k)].some((name) => name.toLowerCase() === typed.toLowerCase()));

  const pick = (kind: Kind) => {
    haptic(10);
    setQuery('');
    onChange(kind);
  };

  if (value) {
    return (
      <div className={styles.field}>
        <span className={styles.fieldLabel}>{tx('What kind of work?', '¿Qué tipo de trabajo?')}</span>
        <div className={styles.kindPicked}>
          <span className={styles.kindPickedLabel}><Icon name="check" size={16} />{kindName(value)}</span>
          <button type="button" className={styles.kindChange} onClick={() => onChange(undefined)}>{tx('Change', 'Cambiar')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.field} role="group" aria-labelledby={labelId}>
      <span id={labelId} className={styles.fieldLabel}>{tx('What kind of work?', '¿Qué tipo de trabajo?')}</span>
      <div className={styles.kindSearch}>
        <Icon name="search" size={17} />
        <input
          className="p-field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tx('Start typing: bakery, dog walker, tattoo…', 'Empieza a escribir: panadería, paseo de perros, tatuajes…')}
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
          {popular.map((k) => (
            <button key={k.label} type="button" className={`p-chip ${styles.trade}`} onClick={() => pick(k)}>{kindName(k)}</button>
          ))}
          <button type="button" className={`p-chip ${styles.trade} ${styles.idea}`} onClick={() => pick(IDEA_KIND)}>
            <Icon name="sparkle" size={14} />{kindName(IDEA_KIND)}
          </button>
        </div>
      )}
    </div>
  );
}
