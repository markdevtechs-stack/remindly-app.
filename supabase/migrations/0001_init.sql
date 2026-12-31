-- Remindly schema. Run in the Supabase SQL editor or via `supabase db push`.
-- All timestamps are stored in UTC (timestamptz). Every table is protected by row-level security.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  email text,
  created_at timestamptz not null default now()
);

create table public.integrations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('teams','google_meet','outlook','google_calendar','gmail','google_classroom','google_tasks')),
  status text not null default 'disconnected' check (status in ('connected','synchronizing','disconnected','permission_expired')),
  account_label text,
  scopes text[] not null default '{}',
  -- OAuth tokens are written/read ONLY by server-side functions using the service role.
  -- They are deliberately not selectable by clients (see column privileges below).
  access_token_enc text,
  refresh_token_enc text,
  token_expires_at timestamptz,
  sync_cursor text,
  last_synced_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

create table public.events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'personal',
  source_id text,              -- original provider event id
  source_url text,             -- link back to the original item
  kind text not null default 'reminder' check (kind in ('meeting','appointment','deadline','reminder','task')),
  title text not null,
  description text,
  location text,
  meeting_link text,
  notes text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  important boolean not null default false,
  reminder_offsets integer[],  -- null = use the user's defaults
  completed_at timestamptz,
  deleted_at timestamptz,      -- set when a provider reports the event as removed
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index events_source_uidx on public.events (user_id, provider, source_id) where source_id is not null;
create index events_user_start_idx on public.events (user_id, starts_at);

create table public.reminders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  offset_min integer not null,
  fire_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','delivered','cancelled')),
  created_at timestamptz not null default now(),
  unique (event_id, offset_min)
);
create index reminders_due_idx on public.reminders (status, fire_at);

create table public.tasks (            -- external task lists (Google Tasks etc.), used from Stage 2
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  source_id text,
  title text not null,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  title text not null,
  body text not null,
  status text not null default 'active' check (status in ('active','snoozed','dismissed','completed')),
  snoozed_until timestamptz,
  created_at timestamptz not null default now(),
  unique (reminder_id)                 -- guarantees one notification per reminder (no duplicates)
);

create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table public.preferences (
  id uuid primary key references auth.users(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  timezone text not null default 'UTC',
  theme text not null default 'system' check (theme in ('light','dark','system')),
  quiet_enabled boolean not null default false,
  quiet_start text not null default '22:00',
  quiet_end text not null default '07:00',
  defaults jsonb not null default '{"meeting":[15],"appointment":[60],"deadline":[1440],"reminder":[0],"task":[0],"important":[1440,60]}',
  updated_at timestamptz not null default now()
);

-- Row-level security: each user can only touch their own rows.
do $$
declare t text;
begin
  foreach t in array array['integrations','events','reminders','tasks','notifications','sync_logs','preferences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

-- Clients may never read OAuth tokens.
revoke select (access_token_enc, refresh_token_enc) on public.integrations from anon, authenticated;
revoke insert, update (access_token_enc, refresh_token_enc, token_expires_at, sync_cursor) on public.integrations from anon, authenticated;

-- Create a profile row on sign-up.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Account deletion (called from Settings). Cascades to every table above.
create function public.delete_my_account() returns void language sql security definer set search_path = public, auth as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
