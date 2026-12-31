-- Phase 2: recurring reminders, pinning, archived alerts and the Pro plan.

alter table public.events add column if not exists pinned boolean not null default false;
alter table public.events add column if not exists recurrence text
  check (recurrence in ('daily','weekdays','weekly','monthly'));

alter table public.notifications drop constraint if exists notifications_status_check;
alter table public.notifications add constraint notifications_status_check
  check (status in ('active','snoozed','dismissed','completed','archived'));

-- The plan is owned by the server. Clients may READ their own row and can never write it,
-- so nobody can switch themselves to Pro from the browser. A billing webhook (service role) writes here.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','pro')),
  status text not null default 'active',
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy "read own subscription" on public.subscriptions for select using (user_id = auth.uid());
