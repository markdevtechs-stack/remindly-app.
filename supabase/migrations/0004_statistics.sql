-- Statistics, attendance, tracking categories and activity history.
-- Safe to run once. Re-running it is harmless.

alter table public.events add column if not exists category_id uuid;
alter table public.events add column if not exists cancelled_at timestamptz;

create table if not exists public.track_categories (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#3b82f6',
  providers text[] not null default '{}',     -- connected apps that feed this category automatically
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.track_categories enable row level security;
drop policy if exists "own rows" on public.track_categories;
create policy "own rows" on public.track_categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.attendance (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  kind text not null default 'other' check (kind in ('class','meeting','appointment','event','other')),
  title text not null,
  description text,
  occurred_at timestamptz not null,
  status text not null check (status in ('present','absent','not_counted')),
  event_id uuid,                               -- set when created from a scheduled event: one record per event
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists attendance_event_once on public.attendance (user_id, event_id) where event_id is not null;
create index if not exists attendance_user_idx on public.attendance (user_id, occurred_at desc);
alter table public.attendance enable row level security;
drop policy if exists "own rows" on public.attendance;
create policy "own rows" on public.attendance for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Append-only log. The id is built from what happened, so the same moment can never be logged twice.
create table if not exists public.history (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null,
  type text not null,
  subject_id text,
  title text not null,
  category_id uuid,
  detail text
);
create index if not exists history_user_idx on public.history (user_id, at desc);
alter table public.history enable row level security;
drop policy if exists "own rows" on public.history;
create policy "own rows" on public.history for all using (user_id = auth.uid()) with check (user_id = auth.uid());
