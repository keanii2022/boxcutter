'use client';

import type { StepProps } from './steps';
import { Button } from '../ui';

// Stub: built in Step 64.3.
export function PlanPreview({ next }: StepProps) {
  return (
    <div>
      <h1 className="p-title">Your plan</h1>
      <div className="p-step-footer"><Button block onClick={next}>Continue</Button></div>
    </div>
  );
}
