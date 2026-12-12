'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';

// The Vercel Supabase integration sets the anon key; newer Supabase projects call it the publishable key.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Without the keys (a fresh checkout, the sample business) the portal keeps its demo sign-in. */
export const realSignIn = Boolean(url && key);

let client: SupabaseClient | null = null;
export function auth() {
  if (!realSignIn) throw new Error('Supabase keys are not set');
  // The browser client finishes Google's return on its own: it trades the ?code= in the URL for a session.
  client ??= createBrowserClient(url!, key!);
  return client.auth;
}

export function signedInAs(user: User) {
  const meta = user.user_metadata ?? {};
  const fullName: string = meta.given_name ?? meta.full_name ?? meta.name ?? '';
  return { email: user.email ?? '', firstName: fullName.trim().split(/\s+/)[0] ?? '' };
}
