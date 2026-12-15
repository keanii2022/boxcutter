import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { emptyData, memoryStore, type MemoryData } from './memoryStore';
import { testInbox } from './testInbox';
import type { Channel, JackStore } from './types';

// Local dev keeps Jack's work in a gitignored file, so the loop runs before the new tables exist.
const FILE = path.join(process.cwd(), '.jack-dev', 'store.json');

async function load(): Promise<MemoryData> {
  try {
    return { ...emptyData(), ...JSON.parse(await readFile(FILE, 'utf8')) };
  } catch {
    return emptyData();
  }
}

// One request at a time, or the portal's refresh could save over an approve that landed mid-read.
let queue: Promise<unknown> = Promise.resolve();

/** Runs one request's work against the dev file: loads it, hands over a store and the test inbox, saves it. */
export function withDevData<T>(work: (store: JackStore, inbox: Channel, data: MemoryData) => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const data = await load();
    const before = JSON.stringify(data);
    const result = await work(memoryStore(data), testInbox(data), data);
    const after = JSON.stringify(data, null, 2);
    if (JSON.stringify(data) !== before) {
      await mkdir(path.dirname(FILE), { recursive: true });
      await writeFile(FILE, after);
    }
    return result;
  });
  queue = run.catch(() => {});
  return run;
}
