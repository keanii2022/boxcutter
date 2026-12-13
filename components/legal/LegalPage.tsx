import type { ReactNode } from 'react';
import s from './LegalPage.module.css';

export const LEGAL_UPDATED = 'December 13, 2026';
export const CONTACT_EMAIL = 'keani@boxcuttersf.com';

export function LegalPage({ title, dated = true, children }: { title: string; dated?: boolean; children: ReactNode }) {
  return (
    <main className={s.page}>
      <div className={s.inner}>
        {/* The home page is plain HTML outside the Next app, so a Link would prefetch it and log a 404. */}
        <a href="/" className={s.brand}><span aria-hidden="true">B</span>BoxCutter</a>
        <h1 className={s.title}>{title}</h1>
        {dated && <p className={s.updated}>Last updated {LEGAL_UPDATED}</p>}
        {children}
        <nav className={s.foot} aria-label="More">
          <a href="/">Home</a>
          <a href="/tools">Free tools</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </nav>
      </div>
    </main>
  );
}
