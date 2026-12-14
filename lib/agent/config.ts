export type TrustLevel = 1 | 2;
export type Language = 'en' | 'es';

export interface QuietHours {
  start: string; // "HH:MM", client's local time
  end: string;
  timeZone: string; // IANA name, e.g. "America/Los_Angeles"
}

export interface ClientConfig {
  clientId: string;
  businessName: string;
  language: Language;
  trustLevel: TrustLevel;
  // Lifting the cold-outreach gate has to be traceable to something the owner signed.
  coldOutreachOkInWriting: { signedBy: string; signedOn: string } | null;
  contacts: string[];
  approvedLinks: string[];
  approvedAttachments: string[];
  // The owner's exact wording. Any price, discount, refund, promise or claim outside these goes to the owner.
  approvedStatements: string[];
  caps: { perHour: number; perDay: number };
  quietHours: QuietHours;
  doNotContact: string[];
  paused: boolean;
}

export interface Draft {
  id: string;
  to: string[];
  body: string;
  attachments: string[];
  // Set only by the approval queue when the owner taps OK, never by whoever wrote the draft.
  ownerApproved: boolean;
}
