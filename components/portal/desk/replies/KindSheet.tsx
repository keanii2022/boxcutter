'use client';

// "For: Hair salon · change": a searchable list of kinds of work, so the reply wording fits their business.
import { useState } from 'react';
import { Row, Sheet } from '@/components/portal/ui';
import { customKind, kindByLabel, kindName, POPULAR, searchKinds, type Kind } from '@/lib/portal/kinds';
import { useLang } from '@/lib/portal/lang';
import { personWord, visitWord } from '@/lib/portal/replies';
import s from './Replies.module.css';

export function KindSheet({ open, current, onClose, onPick }: { open: boolean; current: string; onClose: () => void; onPick: (kind: Kind) => void }) {
  const { tx } = useLang();
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const found = typed ? searchKinds(typed, 8) : POPULAR.map((label) => kindByLabel(label)!);
  const exact = found.some((k) => [k.label, kindName(k)].some((name) => name.toLowerCase() === typed.toLowerCase()));

  const pick = (kind: Kind) => {
    onPick(kind);
    setQuery('');
  };

  return (
    <Sheet open={open} onClose={onClose} title={tx('What kind of work?', '¿Qué tipo de trabajo?')}>
      <p className="p-small">
        {tx(
          `Messages use your words, like appointment or job, client or customer. Now: ${current}.`,
          `Los mensajes usan tus palabras, como cita o trabajo, cliente o paciente. Ahora: ${current}.`,
        )}
      </p>
      <input
        className={`p-field ${s.kindSearch}`}
        placeholder={tx('Search, like barber or plumbing', 'Busca, como barbero o plomería')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={tx('Search kinds of work', 'Buscar tipos de trabajo')}
      />
      <div className={`p-list ${s.kindList}`}>
        {found.map((k) => (
          <Row key={k.label} title={kindName(k)} sub={`${visitWord(k.visit)}, ${personWord(k.person)}`} onClick={() => pick(k)} />
        ))}
        {typed && !exact && <Row title={tx(`Use “${typed}”`, `Usar “${typed}”`)} sub={tx('General wording', 'Palabras generales')} onClick={() => pick(customKind(typed))} />}
      </div>
    </Sheet>
  );
}
