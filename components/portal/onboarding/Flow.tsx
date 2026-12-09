'use client';

import { usePortal } from '@/lib/portal/store';
import { STEPS } from './steps';

// Stub: built in Step 64.4.
export function Flow() {
  const { state, update } = usePortal();
  const ob = state.onboarding;
  const step = Math.min(ob.done ? 0 : ob.step, STEPS.length - 1);
  const { Component } = STEPS[step];
  const set = (patch: Partial<typeof ob>) => update((s) => ({ ...s, onboarding: { ...s.onboarding, ...patch } }));
  return (
    <main className="p-screen p-screen--bare">
      <Component ob={ob} set={set} next={() => set({ step: step + 1 })} back={() => set({ step: Math.max(0, step - 1) })} firstName={state.user?.firstName} gift={state.invite === 'founding-gift'} />
    </main>
  );
}
