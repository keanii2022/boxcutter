'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet } from '../ui';
import type { Freedom } from '@/lib/portal/types';
import { freedomWords } from '@/lib/portal/seed';
import { localeOf, tr, useLang } from '@/lib/portal/lang';
import s from './Permissions.module.css';

const levelLine = (level: Freedom['level']) => ({
  1: tr('He keeps asking first.', 'Sigue preguntando primero.'),
  2: tr('You’ll see each one afterwards in “What Jack did”, and you can turn it off in one tap.', 'Verás cada uno después en “Lo que hizo Jack”, y lo puedes apagar con un toque.'),
  3: tr('He runs this on his own. You can still see every one, and turn it off in one tap.', 'Lo lleva por su cuenta. Igual puedes ver cada uno y apagarlo con un toque.'),
})[level];

const stamp = (d: Date) =>
  d.toLocaleDateString(localeOf(), { weekday: 'short', month: 'short', day: 'numeric' }) + tr(' at ', ' a las ') +
  d.toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

export function SignOffSheet({ freedom, open, onClose, onSign }: {
  freedom: Freedom | null;
  open: boolean;
  onClose: () => void;
  onSign: (freedom: Freedom, signedName: string, signedAt: string) => void;
}) {
  const { tx } = useLang();
  const label = freedom ? freedomWords(freedom).label : '';
  return (
    <Sheet open={open} onClose={onClose} title={freedom ? tx(`Ask for: ${label}`, `Pedir: ${label}`) : undefined} label={tx('Ask for a new freedom', 'Pedir un permiso nuevo')}>
      {/* Keyed so the name field starts empty for each freedom. */}
      {freedom && <SignOffForm key={freedom.id} freedom={freedom} onSign={onSign} />}
    </Sheet>
  );
}

function SignOffForm({ freedom, onSign }: { freedom: Freedom; onSign: (freedom: Freedom, signedName: string, signedAt: string) => void }) {
  const { tx } = useLang();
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
        <p className="p-eyebrow">{tx('What changes', 'Qué cambia')}</p>
        <p>{freedomWords(freedom).detail}</p>
        <p className="p-small">{levelLine(freedom.level)}</p>
      </div>

      <div className={s.signReview}>
        <Icon name="shield" size={19} />
        <p className="p-small">{tx('Keani reviews it, builds it and tests it before it goes live. You’ll get a notification when it’s on.', 'Keani lo revisa, lo arma y lo prueba antes de activarlo. Te llega una notificación cuando esté listo.')}</p>
      </div>

      <label className={s.signLabel} htmlFor="signoff-name">{tx('Type your full name to sign', 'Escribe tu nombre completo para firmar')}</label>
      <input
        id="signoff-name"
        className="p-field"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={tx('Your name', 'Tu nombre')}
        autoComplete="name"
        autoCapitalize="words"
      />

      <div className={s.signPreview} data-empty={!signed} aria-live="polite">
        <span className={s.signInk}>{signed || tx('Your signature', 'Tu firma')}</span>
        <span className={s.signLine} />
        <span className={s.signStamp}>{stamp(now)}</span>
      </div>

      <Button block icon="signature" disabled={!signed} onClick={() => onSign(freedom, signed, new Date().toISOString())}>
        {tx('Sign and send', 'Firmar y enviar')}
      </Button>
    </div>
  );
}
