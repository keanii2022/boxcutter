'use client';

import { useSyncExternalStore } from 'react';

const motionQuery = () => window.matchMedia('(prefers-reduced-motion: reduce)');
const subscribeMotion = (cb: () => void) => { const q = motionQuery(); q.addEventListener('change', cb); return () => q.removeEventListener('change', cb); };
export const useReducedMotion = () => useSyncExternalStore(subscribeMotion, () => motionQuery().matches, () => false);
