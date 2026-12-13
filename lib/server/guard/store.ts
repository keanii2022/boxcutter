import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CAPS, EMERGENCY_DAILY_USD, costUsd, type ModelUsage, type PaidFeature } from './limits';

// The Vercel Supabase integration sets both URL names; the service key never reaches the browser.
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let client: SupabaseClient | null = null;

/** Null when the keys aren't set: callers treat that as "no server-side store". */
export function store() {
  if (!url || !serviceKey) return null;
  client ??= createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export type Claim = { ticket: number } | { ticket: null; reason: 'busy' | 'used' | 'spent' };

/** Checks this person's caps and books the call in one database step. Throws if the store is down. */
export async function claim(db: SupabaseClient, feature: PaidFeature, userId: string | null, ip: string): Promise<Claim> {
  const caps = CAPS[feature];
  const { data, error } = await db.rpc('claim_paid_call', {
    p_user: userId,
    p_ip: ip,
    p_feature: feature,
    p_ever_cap: caps.ever,
    p_day_cap: caps.day,
    p_day_usd: caps.dayUsd,
    p_month_usd: caps.monthUsd,
    p_ip_hour_cap: caps.ipHour,
    p_ip_day_people: caps.ipDayPeople,
  });
  if (error) throw error;
  const row = (data as { ticket: number | null; reason: string | null; site_day_usd: number | string }[] | null)?.[0];
  if (!row) throw new Error('claim_paid_call returned nothing');

  const siteToday = Number(row.site_day_usd);
  if (siteToday >= EMERGENCY_DAILY_USD) {
    console.error(`[guard:EMERGENCY] paid calls are at $${siteToday.toFixed(2)} today (alert line $${EMERGENCY_DAILY_USD}). Nobody is cut off; check paid_usage and the Anthropic console.`);
  }
  if (row.ticket !== null) return { ticket: row.ticket };
  return { ticket: null, reason: row.reason as 'busy' | 'used' | 'spent' };
}

export async function record(db: SupabaseClient, ticket: number, usage: ModelUsage) {
  const { error } = await db
    .from('paid_usage')
    .update({
      cost_usd: costUsd(usage),
      input_tokens: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      output_tokens: usage.output_tokens ?? 0,
    })
    .eq('id', ticket);
  if (error) throw error;
}

export async function release(db: SupabaseClient, ticket: number) {
  const { error } = await db.from('paid_usage').delete().eq('id', ticket);
  if (error) throw error;
}
