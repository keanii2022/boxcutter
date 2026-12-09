'use client';

import type { StepProps } from './steps';
import { Button } from '../ui';

// Stub: built in Step 64.2.
export function Welcome({ next }: StepProps) {
  return (
    <div>
      <h1 className="p-title">Welcome</h1>
      <div className="p-step-footer"><Button block onClick={next}>Continue</Button></div>
    </div>
  );
}
