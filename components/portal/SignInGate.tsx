'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { usePortal } from '@/lib/portal/store';
import { inApp } from './appOnly';

/**
 * Every portal page but sign-in needs someone signed in, inside the home-screen app. Anyone else goes to
 * sign-in, which shows the install steps outside the app. The sample business opened from ?demo is the exception.
 */
export function SignInGate({ children }: { children: ReactNode }) {
  const { state } = usePortal();
  const router = useRouter();
  const path = usePathname();
  const [installed] = useState(inApp);
  const blocked = !path.startsWith('/portal/sign-in') && (Boolean(state.signedOut) || (!installed && !state.demo));
  useEffect(() => {
    if (blocked) router.replace('/portal/sign-in');
  }, [blocked, router]);
  if (blocked) return <div className="p-boot" aria-hidden="true" />;
  return children;
}
