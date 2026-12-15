-- Step 77.4: Jack's morning check-in. Safe to run more than once.
-- Run before deploying 77.4: the server now writes jack_items.kind, and saving a draft fails without it.

alter table public.jack_items add column if not exists kind text;

-- One row per owner per local day the check-in was handled, so overlapping ticks send it at most once.
create table if not exists public.jack_check_ins (
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (owner_id, day)
);

-- Server only: no policies, so the browser can't read or write it.
alter table public.jack_check_ins enable row level security;
revoke all on public.jack_check_ins from anon, authenticated;
