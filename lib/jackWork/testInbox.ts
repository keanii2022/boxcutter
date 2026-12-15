import type { MemoryData } from './memoryStore.ts';
import type { Channel, Inbound } from './types.ts';

/** Fake mail for running the whole loop before any real account. Never reaches anyone. */
export function testInbox(data: MemoryData): Channel {
  const box = (ownerId: string) => (data.testMail[ownerId] ??= { inbox: [], sent: [] });
  return {
    id: 'test-inbox',
    async fetchNew(owner) { return structuredClone(box(owner.ownerId).inbox); },
    async send(owner, item) {
      box(owner.ownerId).sent.push({ to: item.to, subject: item.subject, body: item.body, at: Date.now() });
    },
  };
}

export function dropInTestInbox(data: MemoryData, ownerId: string, message: Omit<Inbound, 'channel'>) {
  (data.testMail[ownerId] ??= { inbox: [], sent: [] }).inbox.push({ ...message, channel: 'test-inbox' });
}
