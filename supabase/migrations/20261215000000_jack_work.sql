-- Step 77.1: Jack's real work. The server (service role) does every write: it reads owners' accounts on a
-- schedule, drafts replies, and sends only what the owner approved. Owners read their own rows through the
-- app's API; Keani's admin can read everyone's. Nothing here is writable from the browser.

create table if not exists public.jack_owners (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  -- Send rules (lib/agent/config.ts ClientConfig): trust level, caps, quiet hours, do-not-contact.
  config jsonb not null,
  -- Accounts Jack works in right now, e.g. {gmail}. Empty = Jack is off for this owner.
  live text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Sign-ins for owners' accounts. token_cipher is AES-256-GCM sealed with a key that only lives in the
-- server's env (lib/jackWork/secrets.ts), so a database leak alone can't open anyone's inbox.
create table if not exists public.jack_connections (
  owner_id uuid not null references auth.users (id) on delete cascade,
  account text not null,
  status text not null default 'connected',
  token_cipher text,
  scopes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (owner_id, account)
);

create table if not exists public.jack_items (
  id text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  channel text not null,
  status text not null check (status in ('waiting', 'queued', 'sending', 'sent', 'skipped', 'blocked')),
  to_address text not null,
  to_name text not null,
  subject text not null default '',
  body text not null default '',
  why text not null default '',
  reply_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  send_at timestamptz,
  approved_by jsonb,
  sent_at timestamptz,
  note text
);
create index if not exists jack_items_owner_created on public.jack_items (owner_id, created_at desc);
create index if not exists jack_items_due on public.jack_items (send_at) where status = 'queued';

-- Messages Jack already read, so a second tick never drafts the same one twice.
create table if not exists public.jack_seen (
  owner_id uuid not null references auth.users (id) on delete cascade,
  channel text not null,
  message_id text not null,
  seen_at timestamptz not null default now(),
  primary key (owner_id, channel, message_id)
);

create table if not exists public.jack_send_log (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  message_id text not null,
  to_addresses text[] not null,
  sent_at timestamptz not null,
  approved_by jsonb not null
);
create index if not exists jack_send_log_owner_sent on public.jack_send_log (owner_id, sent_at desc);

-- Drafting spend, for the monthly cap per owner.
create table if not exists public.jack_spend (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  usd numeric(10, 6) not null,
  at timestamptz not null default now()
);
create index if not exists jack_spend_owner_at on public.jack_spend (owner_id, at);

alter table public.jack_owners enable row level security;
alter table public.jack_connections enable row level security;
alter table public.jack_items enable row level security;
alter table public.jack_seen enable row level security;
alter table public.jack_send_log enable row level security;
alter table public.jack_spend enable row level security;

revoke all on public.jack_owners, public.jack_connections, public.jack_items, public.jack_seen, public.jack_send_log, public.jack_spend from anon, authenticated;
grant select on public.jack_owners, public.jack_items, public.jack_send_log to authenticated;

-- Connections, seen and spend have no policies at all: the browser can't read them.
drop policy if exists "owner reads own jack setup" on public.jack_owners;
create policy "owner reads own jack setup" on public.jack_owners
  for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_portal_admin()));

drop policy if exists "owner reads own jack items" on public.jack_items;
create policy "owner reads own jack items" on public.jack_items
  for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_portal_admin()));

drop policy if exists "owner reads own send log" on public.jack_send_log;
create policy "owner reads own send log" on public.jack_send_log
  for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_portal_admin()));
