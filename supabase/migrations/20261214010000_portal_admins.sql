-- Step 76.2: Keani's admin view reads and saves real owners' portals (approve a plan, hand out tasks,
-- turn on a freedom) from Keani's own phone. Admins are listed here by user id, added by hand in the
-- Supabase SQL editor; nobody can add themselves from the app.

create table if not exists public.portal_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- RLS on with no policies: the app can't read or change the list.
alter table public.portal_admins enable row level security;
revoke all on public.portal_admins from anon, authenticated;

-- Security definer so the check can read the list the caller can't.
create or replace function public.is_portal_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.portal_admins where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_portal_admin() from public, anon;
grant execute on function public.is_portal_admin() to authenticated;

-- Added to the owner-only policies (Postgres ORs them): an admin can read and save every row.
-- Saves still go through the rev check, so an admin and the owner's phone never overwrite each other.
drop policy if exists "admin reads every portal" on public.portal_state;
create policy "admin reads every portal" on public.portal_state
  for select to authenticated using ((select public.is_portal_admin()));

drop policy if exists "admin saves every portal" on public.portal_state;
create policy "admin saves every portal" on public.portal_state
  for update to authenticated
  using ((select public.is_portal_admin()))
  with check ((select public.is_portal_admin()));

-- Make someone an admin (run by hand, with their sign-in email; not kept in this public repo):
--   insert into public.portal_admins (user_id)
--   select id from auth.users where email = 'their@email' on conflict do nothing;
