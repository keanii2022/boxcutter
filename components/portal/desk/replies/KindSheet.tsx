'use client';

// "For: Hair salon · change": a searchable list of kinds of work, so the reply wording fits their business.
import { useState } from 'react';
import { Row, Sheet } from '@/components/portal/ui';
import { customKind, kindByLabel, POPULAR, searchKinds, type Kind } from '@/lib/portal/kinds';
import s from './Replies.module.css';

export function KindSheet({ open, current, onClose, onPick }: { open: boolean; current: string; onClose: () => void; onPick: (kind: Kind) => void }) {
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const found = typed ? searchKinds(typed, 8) : POPULAR.map((label) => kindByLabel(label)!);
  const exact = found.some((k) => k.label.toLowerCase() === typed.toLowerCase());

  const pick = (kind: Kind) => {
    onPick(kind);
    setQuery('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="What kind of work?">
      <p className="p-small">Messages use your words, like appointment or job, client or customer. Now: {current}.</p>
      <input
        className={`p-field ${s.kindSearch}`}
        placeholder="Search, like barber or plumbing"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search kinds of work"
      />
      <div className={`p-list ${s.kindList}`}>
        {found.map((k) => (
          <Row key={k.label} title={k.label} sub={`${k.visit}, ${k.person}`} onClick={() => pick(k)} />
        ))}
        {typed && !exact && <Row title={`Use “${typed}”`} sub="General wording" onClick={() => pick(customKind(typed))} />}
      </div>
    </Sheet>
  );
}
