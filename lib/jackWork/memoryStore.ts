import type { SendLogEntry } from '../agent/sendLog.ts';
import type { Inbound, JackChannel, JackConnection, JackItem, JackStore, Owner } from './types.ts';

/** Everything the in-memory store holds. Plain JSON, so the dev store can keep it in a file. */
export interface MemoryData {
  owners: Record<string, Owner>;
  items: Record<string, JackItem>;
  seen: Record<string, true>;
  log: Record<string, SendLogEntry[]>;
  /** id is only set on bookings made ahead of a model call, so they can be settled. */
  spend: Record<string, { usd: number; at: number; id?: string }[]>;
  connections: Record<string, JackConnection>;
  /** The fake test inbox: mail waiting to be read, and what Jack "sent". */
  testMail: Record<string, { inbox: Inbound[]; sent: { to: string; subject: string; body: string; at: number }[] }>;
  /** Morning check-ins taken, keyed "owner|YYYY-MM-DD". */
  checkIns: Record<string, true>;
}

export const emptyData = (): MemoryData => ({ owners: {}, items: {}, seen: {}, log: {}, spend: {}, connections: {}, testMail: {}, checkIns: {} });

const seenKey = (ownerId: string, channel: JackChannel, id: string) => `${ownerId}|${channel}|${id}`;
const copy = <T>(value: T): T => structuredClone(value);

export function memoryStore(data: MemoryData = emptyData()): JackStore {
  return {
    async owners() { return Object.values(data.owners).filter((o) => o.live.length > 0).map(copy); },
    async owner(ownerId) { return data.owners[ownerId] ? copy(data.owners[ownerId]) : null; },
    async saveOwner(owner) { data.owners[owner.ownerId] = copy(owner); },
    async items(ownerId) {
      return Object.values(data.items).filter((i) => i.ownerId === ownerId).sort((a, b) => b.createdAt - a.createdAt).map(copy);
    },
    async saveItem(item) { data.items[item.id] = copy(item); },
    async createItem(item) {
      if (data.items[item.id]) return false;
      data.items[item.id] = copy(item);
      return true;
    },
    async claimItem(ownerId, id, from, to) {
      const item = data.items[id];
      if (!item || item.ownerId !== ownerId || item.status !== from) return false;
      item.status = to;
      return true;
    },
    async wasSeen(ownerId, channel, id) { return Boolean(data.seen[seenKey(ownerId, channel, id)]); },
    async markSeen(ownerId, channel, id) { data.seen[seenKey(ownerId, channel, id)] = true; },
    async sendLog(ownerId, since) { return (data.log[ownerId] ?? []).filter((e) => e.sentAt >= since).map(copy); },
    async logSend(ownerId, entry) { (data.log[ownerId] ??= []).push(copy(entry)); },
    async spentSince(ownerId, since) { return (data.spend[ownerId] ?? []).filter((s) => s.at >= since).reduce((sum, s) => sum + s.usd, 0); },
    async addSpend(ownerId, usd, at) { (data.spend[ownerId] ??= []).push({ usd, at }); },
    // No await between the check and the push, so overlapping callers can't both pass the cap.
    async reserveSpend(ownerId, usd, at, since, capUsd) {
      const spend = (data.spend[ownerId] ??= []);
      if (spend.filter((s) => s.at >= since).reduce((sum, s) => sum + s.usd, 0) >= capUsd) return null;
      const id = crypto.randomUUID();
      spend.push({ usd, at, id });
      return id;
    },
    async settleSpend(ownerId, reservation, usd) {
      const entry = data.spend[ownerId]?.find((s) => s.id === reservation);
      if (entry) entry.usd = usd;
    },
    async connection(ownerId, account) { const c = data.connections[`${ownerId}|${account}`]; return c ? copy(c) : null; },
    async saveConnection(connection) { data.connections[`${connection.ownerId}|${connection.account}`] = copy(connection); },
    async removeConnection(ownerId, account) { delete data.connections[`${ownerId}|${account}`]; },
    async claimCheckIn(ownerId, day) {
      if (data.checkIns[`${ownerId}|${day}`]) return false;
      data.checkIns[`${ownerId}|${day}`] = true;
      return true;
    },
    async releaseCheckIn(ownerId, day) { delete data.checkIns[`${ownerId}|${day}`]; },
  };
}
