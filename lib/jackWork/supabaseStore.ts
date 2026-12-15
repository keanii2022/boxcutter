import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ClientConfig } from '../agent/config';
import type { ApprovedBy, SendLogEntry } from '../agent/sendLog';
import type { InboundKind, ItemStatus, JackChannel, JackItem, JackStore, Owner } from './types';

type ItemRow = {
  id: string; owner_id: string; channel: JackChannel; status: ItemStatus; to_address: string; to_name: string;
  subject: string; body: string; why: string; reply_to: string | null; created_at: string; updated_at: string;
  send_at: string | null; approved_by: ApprovedBy | null; sent_at: string | null; note: string | null; kind: InboundKind | null;
};

const ms = (iso: string | null) => (iso ? Date.parse(iso) : null);
const iso = (at: number | null) => (at === null ? null : new Date(at).toISOString());

const toItem = (r: ItemRow): JackItem => ({
  id: r.id, ownerId: r.owner_id, channel: r.channel, status: r.status, to: r.to_address, toName: r.to_name,
  subject: r.subject, body: r.body, why: r.why, replyTo: r.reply_to, createdAt: ms(r.created_at)!, updatedAt: ms(r.updated_at)!,
  sendAt: ms(r.send_at), approvedBy: r.approved_by, sentAt: ms(r.sent_at), note: r.note, ...(r.kind ? { kind: r.kind } : {}),
});

const toRow = (i: JackItem): ItemRow => ({
  id: i.id, owner_id: i.ownerId, channel: i.channel, status: i.status, to_address: i.to, to_name: i.toName,
  subject: i.subject, body: i.body, why: i.why, reply_to: i.replyTo, created_at: iso(i.createdAt)!, updated_at: iso(i.updatedAt)!,
  send_at: iso(i.sendAt), approved_by: i.approvedBy, sent_at: iso(i.sentAt), note: i.note, kind: i.kind ?? null,
});

const toOwner = (r: { owner_id: string; config: ClientConfig; live: JackChannel[] }): Owner => ({ ownerId: r.owner_id, config: r.config, live: r.live ?? [] });

function must<T>(result: { data: T; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Jack's work in Supabase, through the service-role client: only the server writes these tables. */
export function supabaseStore(db: SupabaseClient): JackStore {
  return {
    async owners() {
      const rows = must(await db.from('jack_owners').select('owner_id, config, live').neq('live', '{}'));
      return (rows ?? []).map(toOwner);
    },
    async owner(ownerId) {
      const row = must(await db.from('jack_owners').select('owner_id, config, live').eq('owner_id', ownerId).maybeSingle());
      return row ? toOwner(row) : null;
    },
    async saveOwner(owner) {
      must(await db.from('jack_owners').upsert({ owner_id: owner.ownerId, config: owner.config, live: owner.live, updated_at: new Date().toISOString() }));
    },
    async items(ownerId) {
      const rows = must(await db.from('jack_items').select('*').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(200));
      return (rows ?? []).map(toItem);
    },
    async saveItem(item) {
      must(await db.from('jack_items').upsert(toRow(item)));
    },
    async claimItem(ownerId, id, from, to) {
      const rows = must(await db.from('jack_items').update({ status: to, updated_at: new Date().toISOString() })
        .eq('owner_id', ownerId).eq('id', id).eq('status', from).select('id'));
      return (rows ?? []).length > 0;
    },
    async wasSeen(ownerId, channel, messageId) {
      const row = must(await db.from('jack_seen').select('message_id').eq('owner_id', ownerId).eq('channel', channel).eq('message_id', messageId).maybeSingle());
      return Boolean(row);
    },
    async markSeen(ownerId, channel, messageId) {
      must(await db.from('jack_seen').upsert({ owner_id: ownerId, channel, message_id: messageId }));
    },
    async sendLog(ownerId, since) {
      const rows = must(await db.from('jack_send_log').select('message_id, to_addresses, sent_at, approved_by').eq('owner_id', ownerId).gte('sent_at', iso(since)));
      return (rows ?? []).map((r): SendLogEntry => ({ messageId: r.message_id, to: r.to_addresses, sentAt: ms(r.sent_at)!, approvedBy: r.approved_by }));
    },
    async logSend(ownerId, entry) {
      must(await db.from('jack_send_log').insert({ owner_id: ownerId, message_id: entry.messageId, to_addresses: entry.to, sent_at: iso(entry.sentAt), approved_by: entry.approvedBy }));
    },
    async spentSince(ownerId, since) {
      const rows = must(await db.from('jack_spend').select('usd').eq('owner_id', ownerId).gte('at', iso(since)));
      return (rows ?? []).reduce((sum, r) => sum + Number(r.usd), 0);
    },
    async addSpend(ownerId, usd, at) {
      must(await db.from('jack_spend').insert({ owner_id: ownerId, usd, at: iso(at) }));
    },
    async connection(ownerId, account) {
      const row = must(await db.from('jack_connections').select('status, token_cipher, scopes').eq('owner_id', ownerId).eq('account', account).maybeSingle());
      return row ? { ownerId, account, status: row.status, tokenCipher: row.token_cipher, scopes: row.scopes ?? [] } : null;
    },
    async saveConnection(c) {
      must(await db.from('jack_connections').upsert({ owner_id: c.ownerId, account: c.account, status: c.status, token_cipher: c.tokenCipher, scopes: c.scopes, updated_at: new Date().toISOString() }));
    },
    async removeConnection(ownerId, account) {
      must(await db.from('jack_connections').delete().eq('owner_id', ownerId).eq('account', account));
    },
    async claimCheckIn(ownerId, day) {
      // "on conflict do nothing" returns no row when another tick took the day first.
      const rows = must(await db.from('jack_check_ins').upsert({ owner_id: ownerId, day }, { onConflict: 'owner_id,day', ignoreDuplicates: true }).select('owner_id'));
      return (rows ?? []).length > 0;
    },
    async releaseCheckIn(ownerId, day) {
      must(await db.from('jack_check_ins').delete().eq('owner_id', ownerId).eq('day', day));
    },
  };
}
