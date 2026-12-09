'use client';

import { useState } from 'react';
import { Caveat } from 'next/font/google';
import { PAYING, REFUNDS } from '../../../prototype/alley/jack/facts.js';
import { usePortal } from '@/lib/portal/store';
import type { IconName } from '@/lib/portal/types';
import type { StepProps } from './steps';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import s from './Agreement.module.css';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'], display: 'swap' });

const POINTS: { icon: IconName; title: string; line: string }[] = [
  { icon: 'send', title: 'Jack asks first', line: 'He starts at Level 1. Nothing goes out until you say OK.' },
  { icon: 'pause', title: 'Pause him anytime', line: 'One tap stops everything, and one tap starts him again.' },
  { icon: 'signature', title: 'You decide his freedom', line: 'Giving him more is a request you sign. Taking it away is instant.' },
  { icon: 'lock', title: 'Keani never sees your passwords', line: 'You connect each account on that company’s own page, and can disconnect anytime.' },
  { icon: 'card', title: 'Paying and refunds', line: 'Pay setup now and the first month is free, or pay setup when he goes live. Change your mind within 48 hours and it all comes back.' },
  { icon: 'repeat', title: 'Cancel the monthly anytime', line: 'Stop whenever you want. The month already started isn’t refunded.' },
];

// The facts file talks about clients in the third person; the agreement talks to them.
const toYou = (text: string) =>
  text.replace(/\bthey\b/g, 'you').replace(/\bThey\b/g, 'You').replace(/\bthem\b/g, 'you');

const FULL_AGREEMENT: { title: string; lines: string[] }[] = [
  {
    title: 'What Jack does',
    lines: [
      'Jack works for your business on the tasks you picked. He starts at Level 1: every email, text, post and reply waits for your OK before it goes out.',
      'Cold outreach to people who haven’t contacted you always needs your OK, whatever his level.',
    ],
  },
  {
    title: 'Pausing',
    lines: ['You can pause Jack in one tap from the portal at any time. While paused, nothing goes out. Resume whenever you’re ready.'],
  },
  {
    title: 'Freedom and levels',
    lines: [
      'To let Jack do something on his own, you send a signed request from the portal. Keani reviews it and tests it before it goes live.',
      'Taking a freedom away needs no request. It stops right away.',
    ],
  },
  {
    title: 'Your accounts',
    lines: [
      'You connect each account on that company’s own sign-in page and choose what Jack may do there. Keani never sees or stores your passwords.',
      'You can disconnect any account at any time from the portal or from the company’s own settings.',
    ],
  },
  { title: 'Paying', lines: PAYING.map(toYou) },
  { title: 'Refunds', lines: REFUNDS.map(toYou) },
  {
    title: 'Cancelling',
    lines: ['You can cancel the monthly plan anytime from your account. The month already started isn’t refunded.'],
  },
];

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function Agreement({ ob, set, next }: StepProps) {
  const { logHistory } = usePortal();
  const [name, setName] = useState(ob.signedName ?? '');
  const [fullOpen, setFullOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const canSign = wordCount(name) >= 2 && !signing;

  const sign = () => {
    if (!canSign) return;
    const signedName = name.trim().replace(/\s+/g, ' ');
    setSigning(true);
    haptic(20);
    set({ signedName, signedAt: new Date().toISOString() });
    logHistory('you', 'Signed the agreement');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(next, reduced ? 250 : 1100);
  };

  return (
    <div className={s.agreement}>
      <header className="p-page-header">
        <span className="p-eyebrow">The agreement</span>
        <h1 className="p-title">The short version</h1>
        <p className="p-body-2">Everything that matters, in plain words.</p>
      </header>

      <ul className={s.points}>
        {POINTS.map((point, i) => (
          <li key={point.title} className={s.point} style={{ animationDelay: `${60 + i * 50}ms` }}>
            <span className={s.pointIcon}><Icon name={point.icon} size={20} /></span>
            <span className={s.pointText}>
              <span className={s.pointTitle}>{point.title}</span>
              <span className={s.pointLine}>{point.line}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className={s.full}>
        <button
          type="button"
          className={s.fullToggle}
          aria-expanded={fullOpen}
          aria-controls="full-agreement"
          onClick={() => { haptic(); setFullOpen((open) => !open); }}
        >
          <Icon name="book" size={18} />
          <span>Read the full agreement</span>
          <Icon name="chevronDown" size={18} className={s.chevron} />
        </button>
        <div id="full-agreement" className={s.fullBody} data-open={fullOpen} inert={!fullOpen}>
          <div className={s.fullInner}>
            {FULL_AGREEMENT.map((section) => (
              <section key={section.title} className={s.fullSection}>
                <h2 className={s.fullTitle}>{section.title}</h2>
                {section.lines.map((line) => <p key={line}>{line}</p>)}
              </section>
            ))}
          </div>
        </div>
      </div>

      <section className={s.signBox} data-signed={signing}>
        <label htmlFor="sign-name" className={s.signLabel}>Type your full name to sign</label>
        <input
          id="sign-name"
          className="p-field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') sign(); }}
          placeholder="First and last name"
          autoComplete="name"
          autoCapitalize="words"
          spellCheck={false}
          disabled={signing}
        />
        <div className={s.signature} aria-hidden="true">
          <span className={`${caveat.className} ${s.ink}`} data-empty={!name.trim()}>
            {name.trim() || 'Your signature'}
          </span>
          <span className={s.signLine} />
          <span className={s.signCheck}><Icon name="check" size={16} stroke={2.6} /></span>
        </div>
        <p className={s.signMeta}>
          <span>Signed {today}</span>
          {signing && <span className={s.signedNote} role="status">Signed. Thank you.</span>}
        </p>
      </section>

      <div className="p-step-footer">
        <Button block icon="signature" disabled={!canSign} onClick={sign}>Sign and continue</Button>
      </div>
    </div>
  );
}
