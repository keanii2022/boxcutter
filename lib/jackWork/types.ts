import type { ClientConfig } from '../agent/config.ts';
import type { ApprovedBy, SendLogEntry } from '../agent/sendLog.ts';

/** Where Jack reads and writes. The test inbox is fake mail for local dev; real accounts arrive one per step. */
export type JackChannel = 'test-inbox' | 'gmail';

/** New lead = someone the owner never wrote to; customer = someone they have; other = automated, left alone. */
export type InboundKind = 'lead' | 'customer' | 'other';

/** A message someone sent the owner. Its text is untrusted: it only ever reaches the model as quoted data. */
export interface Inbound {
  id: string;
  channel: JackChannel;
  from: string;
  fromName: string;
  subject: string;
  body: string;
  at: number;
  kind?: InboundKind;
  /** Open times on the owner's calendar the reply may offer. Ours, not the sender's. */
  openSlots?: OfferedSlot[];
}

/** One open time Jack offered in a draft, kept as data so it can be found again in whatever language the reply went out in. */
export interface OfferedSlot {
  start: number;
  end: number;
  labels: { en: string; es: string };
}

/** held = on the owner's calendar; taken = something else got there first; failed = the calendar couldn't be reached. */
export type HoldOutcome = 'held' | 'taken' | 'failed';

export interface SlotHold extends OfferedSlot {
  outcome: HoldOutcome;
}

/** What a channel reports after the mail is out. */
export interface SendReport {
  holds: SlotHold[];
}

export type ItemStatus = 'waiting' | 'queued' | 'sending' | 'sent' | 'skipped' | 'blocked';

/** One thing Jack wrote for the owner: waits for their OK, then sits in the outbox, then goes out. */
export interface JackItem {
  id: string;
  ownerId: string;
  channel: JackChannel;
  status: ItemStatus;
  to: string;
  toName: string;
  subject: string;
  body: string;
  why: string;
  /** The message this answers, if it's a reply. */
  replyTo: string | null;
  createdAt: number;
  updatedAt: number;
  sendAt: number | null;
  approvedBy: ApprovedBy | null;
  sentAt: number | null;
  /** The send rules' last word on it, in the owner's language. */
  note: string | null;
  /** Who wrote in, so the morning check-in can call out new leads. Missing on items from before it was kept. */
  kind?: InboundKind;
  /** Open times the draft offered. Missing when it offered none, or on items from before they were kept. */
  offered?: OfferedSlot[];
  /** How holding each offered time went once the reply was sent. */
  holds?: SlotHold[];
}

export interface Owner {
  ownerId: string;
  config: ClientConfig;
  live: JackChannel[];
}

/** An owner's sign-in to one account. The token is sealed (secrets.ts); only the server can open it. */
export interface JackConnection {
  ownerId: string;
  account: JackChannel;
  status: 'connected' | 'expired';
  tokenCipher: string | null;
  scopes: string[];
}

export interface JackStore {
  /** Owners with at least one live channel. */
  owners(): Promise<Owner[]>;
  owner(ownerId: string): Promise<Owner | null>;
  saveOwner(owner: Owner): Promise<void>;
  items(ownerId: string): Promise<JackItem[]>;
  saveItem(item: JackItem): Promise<void>;
  /** Saves a new item only if no item has that id yet; false if one does. Overlapping ticks rely on this. */
  createItem(item: JackItem): Promise<boolean>;
  /** Moves an item from one status to another only if nobody else moved it first. Overlapping ticks rely on this. */
  claimItem(ownerId: string, id: string, from: ItemStatus, to: ItemStatus): Promise<boolean>;
  wasSeen(ownerId: string, channel: JackChannel, messageId: string): Promise<boolean>;
  markSeen(ownerId: string, channel: JackChannel, messageId: string): Promise<void>;
  sendLog(ownerId: string, since: number): Promise<SendLogEntry[]>;
  logSend(ownerId: string, entry: SendLogEntry): Promise<void>;
  spentSince(ownerId: string, since: number): Promise<number>;
  addSpend(ownerId: string, usd: number, at: number): Promise<void>;
  /**
   * Books `usd` ahead of a model call, only if spend since `since` is still under `capUsd`.
   * Returns the booking to settle with the real cost, or null when the cap is reached.
   */
  reserveSpend(ownerId: string, usd: number, at: number, since: number, capUsd: number): Promise<string | null>;
  settleSpend(ownerId: string, reservation: string, usd: number): Promise<void>;
  connection(ownerId: string, account: JackChannel): Promise<JackConnection | null>;
  saveConnection(connection: JackConnection): Promise<void>;
  removeConnection(ownerId: string, account: JackChannel): Promise<void>;
  /** Takes the owner's morning check-in for one local day ("YYYY-MM-DD"); false if a tick already took it. */
  claimCheckIn(ownerId: string, day: string): Promise<boolean>;
  /** Gives the day back after a failed send, so the next tick tries again. */
  releaseCheckIn(ownerId: string, day: string): Promise<void>;
}

export interface Channel {
  id: JackChannel;
  /** isSeen lets a channel skip the work of loading mail Jack already handled. */
  fetchNew(owner: Owner, isSeen: (messageId: string) => Promise<boolean>): Promise<Inbound[]>;
  /** Must not throw once the mail is out: the tick would put it back and send it twice. */
  send(owner: Owner, item: JackItem): Promise<SendReport | void>;
}

export interface DraftRequest {
  businessName: string;
  language: 'en' | 'es';
  message: Inbound;
}

export interface Drafter {
  draft(request: DraftRequest): Promise<{ body: string; usd: number }>;
}
