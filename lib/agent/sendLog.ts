import type { TrustLevel } from './config.ts';

export type ApprovedBy = { by: 'owner' } | { by: 'trust-level'; level: TrustLevel };

export interface SendLogEntry {
  readonly messageId: string;
  readonly to: readonly string[];
  readonly sentAt: number;
  readonly approvedBy: ApprovedBy;
}

export type SendLog = readonly SendLogEntry[];

export const emptySendLog: SendLog = Object.freeze([]);

export function appendSend(log: SendLog, entry: SendLogEntry): SendLog {
  const frozenEntry = Object.freeze({ ...entry, to: Object.freeze([...entry.to]), approvedBy: Object.freeze({ ...entry.approvedBy }) });
  return Object.freeze([...log, frozenEntry]);
}
