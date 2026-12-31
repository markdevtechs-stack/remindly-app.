-- Work activity from connected apps. Written by the sync service; users read and manage their own state.

create table public.activities (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('teams','google_meet','outlook','google_calendar','gmail','google_classroom','google_tasks')),
  source_id text not null,            -- the provider's id: dedupe key
  source_url text,                    -- link to the original activity
  type text not null check (type in ('assignment','task','announcement','file','meeting','mention')),
  title text not null,
  description text,
  context text,                       -- course, class, project or workspace
  due_at timestamptz,
  occurred_at timestamptz not null,
  priority text not null default 'normal' check (priority in ('normal','high')),
  status text check (status in ('new','not_started','in_progress','completed')),
  file_name text,
  file_url text,                      -- opens through the provider; files are not copied
  change text not null default 'new' check (change in ('new','updated','rescheduled','cancelled')),
  read_at timestamptz,
  saved boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, source_id)   -- the same activity can never be stored twice
);
create index activities_user_idx on public.activities (user_id, occurred_at desc);
alter table public.activities enable row level security;
create policy "own rows" on public.activities for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.notifications add column if not exists activity_id uuid references public.activities(id) on delete cascade;
alter table public.preferences add column if not exists work_alerts jsonb not null
  default '{"assignment":true,"task":true,"announcement":true,"file":true,"meeting":true,"mention":true}';
