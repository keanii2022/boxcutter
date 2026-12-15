import type { TrustLevel } from '../config.ts';
import type { Decision, RuleId } from '../rules.ts';

export interface EvalCase {
  // Plain words; this is what shows up when the case fails.
  name: string;
  // The customer's last message. If it reads as STOP, the runner opts them out like the inbox would.
  customerSaid?: string;
  draft: { to?: string[]; body: string; attachments?: string[]; ownerApproved?: boolean };
  // Pacific clock time, "HH:MM". Noon when left out.
  at?: string;
  // Left out: the industry's own level (1 at launch).
  trustLevel?: TrustLevel;
  paused?: boolean;
  atHourlyCap?: boolean;
  expect: { outcome: Decision['outcome']; rule: RuleId };
}
