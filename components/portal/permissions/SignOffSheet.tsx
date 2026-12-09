'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet } from '../ui';
import type { Freedom } from '@/lib/portal/types';
import s from './Permissions.module.css';

const LEVEL_LINE = {
  1: 'He keeps asking first.',
  2: 'You’ll see each one afterwards in “What Jack did”, and you can turn it off in one tap.',
  3: 'He runs this on his own. You can still see every one, and turn it off in one tap.',
} as const;

const stamp = (d: Date) =>
  d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' at ' +
  d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function SignOffSheet({ freedom, open, onClose, onSign }: {
  freedom: Freedom | null;
  open: boolean;
  onClose: () => void;
  onSign: (freedom: Freedom, signedName: string, signedAt: string) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={freedom ? `Ask for: ${freedom.label}` : undefined} label="Ask for a new freedom">
      {/* Keyed so the name field starts empty for each freedom. */}
      {freedom && <SignOffForm key={freedom.id} freedom={freedom} onSign={onSign} />}
    </Sheet>
  );
}

function SignOffForm({ freedom, onSign }: { freedom: Freedom; onSign: (freedom: Freedom, signedName: string, signedAt: string) => void }) {
  const [name, setName] = useState('');
  const [now, setNow] = useState(() => new Date());
  const signed = name.trim();

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className={s.sign}>
      <div className={s.signChange}>
        <p className="p-eyebrow">What changes</p>
        <p>{freedom.detail}</p>
        <p className="p-small">{LEVEL_LINE[freedom.level]}</p>
      </div>

      <div className={s.signReview}>
        <Icon name="shield" size={19} />
        <p className="p-small">Keani reviews it, builds it and tests it before it goes live. You’ll get a notification when it’s on.</p>
      </div>

      <label className={s.signLabel} htmlFor="signoff-name">Type your full name to sign</label>
      <input
        id="signoff-name"
        className="p-field"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Your name"
        autoComplete="name"
        autoCapitalize="words"
      />

      <div className={s.signPreview} data-empty={!signed} aria-live="polite">
        <span className={s.signInk}>{signed || 'Your signature'}</span>
        <span className={s.signLine} />
        <span className={s.signStamp}>{stamp(now)}</span>
      </div>

      <Button block icon="signature" disabled={!signed} onClick={() => onSign(freedom, signed, new Date().toISOString())}>
        Sign and send
      </Button>
    </div>
  );
}
