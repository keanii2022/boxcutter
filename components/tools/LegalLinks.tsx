'use client';

import Link from 'next/link';
import { useLang } from '@/lib/portal/lang';
import s from './LegalLinks.module.css';

export function LegalLinks() {
  const { tx } = useLang();
  return (
    <nav className={s.links} aria-label={tx('Legal', 'Legal')}>
      <Link href="/privacy">{tx('Privacy', 'Privacidad')}</Link>
      <Link href="/terms">{tx('Terms', 'Términos')}</Link>
    </nav>
  );
}
