'use client';

import { useCallback, useEffect, useState } from 'react';
import type { JackItem } from '@/lib/jackWork/types';
import type { GmailStatus } from '@/lib/jackWork/connect';
import type { SweepResult } from '@/lib/jackWork/sweep';
import { auth, realSignIn } from './auth';

export type JackWorkAction = 'approve' | 'skip' | 'cancel' | 'edit';
export type JackWorkResult = { ok: true; item: JackItem } | { ok: false; reason: string };

// Cards appear on the next scheduled check; this only decides how soon an open portal notices them.
const REFRESH_MS = 30_000;

async function headers(): Promise<HeadersInit> {
  if (!realSignIn) return {};
  const { data } = await auth().getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

/** Jack's real work for this owner, from the server. Off for the sample business, whose Jack is scripted. */
export function useJackWork(enabled: boolean) {
  const [live, setLive] = useState<string[]>([]);
  const [items, setItems] = useState<JackItem[]>([]);
  const [gmail, setGmail] = useState<GmailStatus | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/jack-work/items', { headers: await headers(), cache: 'no-store' });
      if (!res.ok) return;
      const body = (await res.json()) as { live: string[]; items: JackItem[]; gmail?: GmailStatus };
      setLive(body.live);
      setItems(body.items);
      setGmail(body.gmail ?? 'off');
    } catch {
      // Offline: keep what's on screen; the next refresh catches up.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // Deferred a tick so the first load isn't a state update inside the effect itself.
    const first = setTimeout(refresh, 0);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [enabled, refresh]);

  const act = useCallback(async (action: JackWorkAction, id: string, body?: string): Promise<JackWorkResult> => {
    try {
      const res = await fetch('/api/jack-work/items', {
        method: 'POST',
        headers: { ...(await headers()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, body }),
      });
      const result = (await res.json()) as JackWorkResult;
      if (result.ok) setItems((all) => all.map((i) => (i.id === id ? result.item : i)));
      return result;
    } catch {
      return { ok: false, reason: 'offline' };
    }
  }, []);

  return { live: enabled ? live : [], items: enabled ? items : [], gmail: enabled ? gmail : null, act, refresh };
}

/** Sends the owner to Google's own sign-in page to give Jack their Gmail. False if it couldn't start. */
export async function connectGmail(profile: { businessName: string; language: 'en' | 'es'; email?: string }): Promise<boolean> {
  try {
    const res = await fetch('/api/jack-work/google', {
      method: 'POST',
      headers: { ...(await headers()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', ...profile }),
    });
    const body = (await res.json()) as { url?: string };
    if (!res.ok || !body.url) return false;
    window.location.assign(body.url);
    return true;
  } catch {
    return false;
  }
}

/** Jack reads the owner's recent Gmail headers and says who he found. Nothing is kept until the owner swipes. */
export async function runGmailSweep(): Promise<SweepResult> {
  try {
    const res = await fetch('/api/jack-work/sweep', { method: 'POST', headers: await headers(), cache: 'no-store' });
    return (await res.json()) as SweepResult;
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export async function disconnectGmail(): Promise<boolean> {
  try {
    const res = await fetch('/api/jack-work/google', {
      method: 'POST',
      headers: { ...(await headers()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'disconnect' }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
