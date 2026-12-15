'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { usePortal } from '@/lib/portal/store';
import { inApp } from './appOnly';
import { canOpen } from '@/lib/portal/access';

/**
 * Every portal page but sign-in needs someone signed in, inside the home-screen app. Anyone else goes to
 * sign-in, which shows the install steps outside the app. The sample business opened from ?demo is the exception.
 * A screen their account doesn't have yet (Jack's, before he runs for them) sends them home.
 * The page Google sends them back to after connecting Gmail is open too: it can land in Safari, not the app.
 */
export function SignInGate({ children }: { children: ReactNode }) {
  const { state } = usePortal();
  const router = useRouter();
  const path = usePathname();
  const [installed] = useState(inApp);
  const open = path.startsWith('/portal/sign-in') || path.startsWith('/portal/connected');
  const blocked = !open && (Boolean(state.signedOut) || (!installed && !state.demo));
  const notYours = !blocked && !canOpen(path, state);
  useEffect(() => {
    if (blocked) router.replace('/portal/sign-in');
    else if (notYours) router.replace('/portal');
  }, [blocked, notYours, router]);
  if (blocked || notYours) return <div className="p-boot" aria-hidden="true" />;
  return children;
}
