-- Step 65.20: one row per paid model call, so caps and spend live in the database, not in one
-- server's memory. Written only by the server with the service role key; browsers can't read or write it.

create table if not exists public.paid_usage (
  id bigint generated always as identity primary key,
  -- Null for Jack, who chats without an account and is capped by IP instead.
  user_id uuid references auth.users (id) on delete set null,
  ip text not null,
  feature text not null check (feature in ('idea', 'paste', 'jack')),
  cost_usd numeric(12, 6) not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists paid_usage_user_idx on public.paid_usage (user_id, feature, created_at);
create index if not exists paid_usage_ip_idx on public.paid_usage (ip, feature, created_at);
create index if not exists paid_usage_created_idx on public.paid_usage (created_at);

-- RLS on with no policies: only the service role (which skips RLS) touches the table.
alter table public.paid_usage enable row level security;
revoke all on public.paid_usage from anon, authenticated;

-- Checks every cap and, if all pass, books the call in one step. The lock per person (or per IP for
-- Jack) stops two quick requests from both slipping under a cap like "idea starter once ever".
-- A null cap means "no cap". Returns the new row id as the ticket, or a reason and no ticket.
create or replace function public.claim_paid_call(
  p_user uuid,
  p_ip text,
  p_feature text,
  p_ever_cap integer,
  p_day_cap integer,
  p_day_usd numeric,
  p_month_usd numeric,
  p_ip_hour_cap integer,
  p_ip_day_people integer
)
returns table (ticket bigint, reason text, site_day_usd numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day timestamptz := date_trunc('day', now());
  v_month timestamptz := date_trunc('month', now());
  v_site numeric;
  v_count integer;
  v_usd numeric;
begin
  perform pg_advisory_xact_lock(hashtext('paid_usage:' || coalesce(p_user::text, 'ip:' || p_ip)));

  select coalesce(sum(u.cost_usd), 0) into v_site from paid_usage u where u.created_at >= v_day;

  if p_ip_hour_cap is not null then
    select count(*) into v_count from paid_usage u
      where u.ip = p_ip and u.feature = p_feature and u.created_at >= now() - interval '1 hour';
    if v_count >= p_ip_hour_cap then
      return query select null::bigint, 'busy'::text, v_site;
      return;
    end if;
  end if;

  -- Many fresh accounts from one network in a day looks like someone farming emails.
  if p_user is not null and p_ip_day_people is not null then
    select count(distinct u.user_id) into v_count from paid_usage u
      where u.ip = p_ip and u.created_at >= v_day and u.user_id is not null and u.user_id <> p_user;
    if v_count >= p_ip_day_people then
      return query select null::bigint, 'busy'::text, v_site;
      return;
    end if;
  end if;

  if p_ever_cap is not null then
    select count(*) into v_count from paid_usage u
      where u.feature = p_feature
        and ((p_user is not null and u.user_id = p_user) or (p_user is null and u.user_id is null and u.ip = p_ip));
    if v_count >= p_ever_cap then
      return query select null::bigint, 'used'::text, v_site;
      return;
    end if;
  end if;

  select count(*), coalesce(sum(u.cost_usd), 0) into v_count, v_usd from paid_usage u
    where u.feature = p_feature and u.created_at >= v_day
      and ((p_user is not null and u.user_id = p_user) or (p_user is null and u.user_id is null and u.ip = p_ip));
  if p_day_cap is not null and v_count >= p_day_cap then
    return query select null::bigint, 'used'::text, v_site;
    return;
  end if;
  if p_day_usd is not null and v_usd >= p_day_usd then
    return query select null::bigint, 'spent'::text, v_site;
    return;
  end if;

  if p_month_usd is not null then
    select coalesce(sum(u.cost_usd), 0) into v_usd from paid_usage u
      where u.created_at >= v_month
        and ((p_user is not null and u.user_id = p_user) or (p_user is null and u.user_id is null and u.ip = p_ip));
    if v_usd >= p_month_usd then
      return query select null::bigint, 'spent'::text, v_site;
      return;
    end if;
  end if;

  return query
    insert into paid_usage (user_id, ip, feature) values (p_user, p_ip, p_feature)
    returning paid_usage.id, null::text, v_site;
end;
$$;

revoke execute on function public.claim_paid_call(uuid, text, text, integer, integer, numeric, numeric, integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_paid_call(uuid, text, text, integer, integer, numeric, numeric, integer, integer)
  to service_role;

-- Who and what costs money, this month (run in the Supabase SQL editor):
--   select coalesce(u.email, 'jack · ' || p.ip) as who, p.feature, count(*) as calls, sum(p.cost_usd) as usd
--   from paid_usage p left join auth.users u on u.id = p.user_id
--   where p.created_at >= date_trunc('month', now())
--   group by 1, 2 order by usd desc;
