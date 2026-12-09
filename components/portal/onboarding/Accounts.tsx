'use client';

import type { StepProps } from './steps';
import { Button } from '../ui';

// Stub: built in Step 64.3.
export function Accounts({ next }: StepProps) {
  return (
    <div>
      <h1 className="p-title">Which accounts do you use?</h1>
      <div className="p-step-footer"><Button block onClick={next}>Continue</Button></div>
    </div>
  );
}
