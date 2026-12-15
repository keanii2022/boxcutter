'use client';

// Keani's admin view on real owners: who's an admin, every owner's saved portal, and saving a change to one.
// Admins are rows in portal_admins (supabase/migrations/20261214010000_portal_admins.sql), added by hand.
import { realSignIn, supabase } from './auth';
import { remote, TABLE } from './cloud';
import { changeRemote, type Row } from './sync';
import type { PortalState } from './types';
import { withoutFakeConnections } from './access';

export interface ClientPortal extends Row {
  userId: string;
  updatedAt: string;
}

export async function isPortalAdmin(): Promise<boolean> {
  if (!realSignIn) return false;
  const { data, error } = await supabase().rpc('is_portal_admin');
  return !error && data === true;
}

/** Every owner's saved portal except Keani's own, last saved first. */
export async function listClientPortals(): Promise<ClientPortal[]> {
  const { data: auth } = await supabase().auth.getSession();
  const me = auth.session?.user.id;
  const { data, error } = await supabase().from(TABLE).select('user_id, state, rev, updated_at').order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data
    .filter((row) => row.user_id !== me)
    .map((row) => ({ userId: row.user_id, state: withoutFakeConnections(row.state as PortalState), rev: Number(row.rev), updatedAt: row.updated_at }));
}

export const saveClientPortal = (userId: string, change: (state: PortalState) => PortalState) => changeRemote(remote, userId, change);
