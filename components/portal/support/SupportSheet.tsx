'use client';

import { Sheet } from '../ui';

// Stub: built in Step 64.8.
export function SupportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Help, any time"><p className="p-body-2">Coming soon.</p></Sheet>;
}
