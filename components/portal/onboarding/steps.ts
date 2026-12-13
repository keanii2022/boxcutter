// The sign-up cards, in order. Flow.tsx (the container) renders one at a time with card-to-card
// transitions; each card renders its own content and its own footer button, and calls next() when done.
import type { ComponentType } from 'react';
import type { Onboarding } from '@/lib/portal/types';
import { Welcome } from './Welcome';
import { OffYourPlate } from './OffYourPlate';
import { Accounts } from './Accounts';
import { PlanPreview } from './PlanPreview';
import { Agreement } from './Agreement';
import { GettingReady } from './GettingReady';
import { Done } from './Done';

export interface StepProps {
  ob: Onboarding;
  /** Saves as they go, so they can stop and come back. */
  set: (patch: Partial<Onboarding>) => void;
  next: () => void;
  back: () => void;
  /** Their first name, if sign-in gave us one. */
  firstName?: string;
  /** Founding gift invite: real prices shown crossed out to $0. */
  gift: boolean;
}

export const STEPS: { id: string; label: string; es: string; Component: ComponentType<StepProps> }[] = [
  { id: 'welcome', label: 'Welcome', es: 'Bienvenida', Component: Welcome },
  { id: 'plate', label: 'Off your plate', es: 'Lo que te quito', Component: OffYourPlate },
  { id: 'accounts', label: 'Your accounts', es: 'Tus cuentas', Component: Accounts },
  { id: 'plan', label: 'Your plan', es: 'Tu plan', Component: PlanPreview },
  { id: 'agreement', label: 'Agreement', es: 'Acuerdo', Component: Agreement },
  { id: 'ready', label: 'Getting ready', es: 'Preparando', Component: GettingReady },
  { id: 'done', label: 'Done', es: 'Listo', Component: Done },
];
