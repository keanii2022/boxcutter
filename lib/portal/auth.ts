'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getLang } from './lang';

// The Vercel Supabase integration sets the anon key; newer Supabase projects call it the publishable key.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Without the keys (a fresh checkout, the sample business) the portal keeps its demo sign-in. */
export const realSignIn = Boolean(url && key);

let client: SupabaseClient | null = null;
/** The one browser client: sign-in and the saved portal (lib/portal/cloud.ts) share its session. */
export function supabase() {
  if (!realSignIn) throw new Error('Supabase keys are not set');
  // The browser client finishes Google's return on its own: it trades the ?code= in the URL for a session.
  client ??= createBrowserClient(url!, key!);
  return client;
}
export const auth = () => supabase().auth;

export function signedInAs(user: User) {
  const meta = user.user_metadata ?? {};
  const fullName: string = meta.given_name ?? meta.full_name ?? meta.name ?? '';
  return { email: user.email ?? '', firstName: fullName.trim().split(/\s+/)[0] ?? '' };
}

/** Asks the server to start the welcome emails. It ignores anyone whose account isn't brand new. */
export async function startSignupEmails() {
  const { data } = await auth().getSession();
  const token = data.session?.access_token;
  if (!token) return;
  await fetch('/api/signup-emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: getLang() }),
    // The portal navigates away right after sign-in; this lets the request finish anyway.
    keepalive: true,
  }).catch(() => {});
}
