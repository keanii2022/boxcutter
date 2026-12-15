-- Step 64.9: a signed-in owner's portal (quotes, replies, leads, settings) saved off the phone.
-- One row per owner holding the whole portal state; the phone keeps its own copy as an offline cache.
-- Row-level security: an owner can only ever read or write their own row.

create table if not exists public.portal_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  -- Goes up by one on every save. A phone saves "where rev is still what I last saw", so two phones
  -- can't silently overwrite each other: the loser pulls, merges and tries again.
  rev bigint not null default 1,
  updated_at timestamptz not null default now(),
  -- Keeps one owner from filling the free database tier.
  constraint portal_state_size check (octet_length(state::text) < 1000000),
  constraint portal_state_is_object check (jsonb_typeof(state) = 'object')
);

alter table public.portal_state enable row level security;

revoke all on public.portal_state from anon, authenticated;
grant select, insert, update on public.portal_state to authenticated;

drop policy if exists "owner reads own portal" on public.portal_state;
create policy "owner reads own portal" on public.portal_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "owner creates own portal" on public.portal_state;
create policy "owner creates own portal" on public.portal_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "owner saves own portal" on public.portal_state;
create policy "owner saves own portal" on public.portal_state
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The server owns rev and updated_at, so a phone can't skip ahead or fake a time.
create or replace function public.portal_state_stamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
  else
    if new.rev is distinct from old.rev + 1 then
      raise exception 'portal_state rev must go up by one (was %, got %)', old.rev, new.rev
        using errcode = '40001';
    end if;
    new.user_id := old.user_id;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists portal_state_stamp on public.portal_state;
create trigger portal_state_stamp
  before insert or update on public.portal_state
  for each row execute function public.portal_state_stamp();

-- Who saved last, and how big (run in the Supabase SQL editor):
--   select u.email, p.rev, p.updated_at, octet_length(p.state::text) as bytes
--   from portal_state p join auth.users u on u.id = p.user_id order by p.updated_at desc;
