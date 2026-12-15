import 'server-only';
import { store as serviceStore } from '@/lib/server/guard/store';
import { claudeDrafter } from './claudeDrafter';
import { withDevData } from './devStore';
import { supabaseStore } from './supabaseStore';
import type { Channel, Drafter, JackChannel, JackStore } from './types';

/** Local dev runs Jack on a file and a fake inbox; production on Supabase and owners' real accounts. */
export const devJack = process.env.NODE_ENV !== 'production';
export const DEV_OWNER = 'dev-owner';

type Channels = Partial<Record<JackChannel, Channel>>;

/** Null in production until the service-role key is set. */
export async function withJack<T>(work: (store: JackStore, channels: Channels) => Promise<T>): Promise<T | null> {
  if (devJack) return withDevData((store, inbox) => work(store, { 'test-inbox': inbox }));
  const db = serviceStore();
  if (!db) return null;
  // Real accounts plug in here one at a time (Gmail is next).
  return work(supabaseStore(db), {});
}

// Without an API key Jack still reads mail; each card just asks the owner to write the reply.
const blankDrafter: Drafter = { async draft() { return { body: '', usd: 0 }; } };

// Local dev without a key: a fixed reply, so the loop can be walked end to end for free.
const devDrafter: Drafter = {
  async draft({ businessName, message }) {
    return { body: `Hi ${message.fromName.split(' ')[0] || 'there'}, thanks for reaching out! We can take a look this week. Stop by any time we're open, or reply with a time that works.\n\n${businessName}`, usd: 0 };
  },
};

export function drafter(): Drafter {
  return claudeDrafter() ?? (devJack ? devDrafter : blankDrafter);
}

/** Who is asking: the signed-in owner in production; the one dev owner locally. Null = not allowed. */
export async function ownerFrom(request: Request): Promise<string | null> {
  if (devJack) return DEV_OWNER;
  const db = serviceStore();
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!db || !token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user?.email_confirmed_at) return null;
  return data.user.id;
}
