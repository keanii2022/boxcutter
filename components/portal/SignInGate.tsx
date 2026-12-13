'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { usePortal } from '@/lib/portal/store';

/** Every portal page but sign-in needs someone signed in; a signed-out visitor goes straight to sign-in. */
export function SignInGate({ children }: { children: ReactNode }) {
  const { state } = usePortal();
  const router = useRouter();
  const path = usePathname();
  const blocked = Boolean(state.signedOut) && !path.startsWith('/portal/sign-in');
  useEffect(() => {
    if (blocked) router.replace('/portal/sign-in');
  }, [blocked, router]);
  if (blocked) return <div className="p-boot" aria-hidden="true" />;
  return children;
}
