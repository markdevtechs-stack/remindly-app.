# Remindly — Stage 1

A personal schedule and reminder manager: connect your apps once, see everything important in one place, get reminded automatically.

**This is Stage 1** (UI, auth, dashboard, app cards, manual events, unified schedule, personal reminders, notifications). Real Google/Microsoft integrations are Stage 2 and are deliberately **not faked**: every external app shows as "Not connected" with no sample data, and its Connect button is disabled until Stage 2 ships.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 27 tests: parser, reminders, quiet hours, dedupe, store
npm run build      # typecheck + production build
```

**Without Supabase keys** the app runs in "this device" mode: a name screen, and all data persists in the browser. **With keys** you get real accounts, Postgres storage, RLS and multi-device sync:

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor.
3. `cp .env.example .env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## What works in Stage 1

- Sign up / sign in (Supabase Auth), account deletion (`delete_my_account()` RPC), sign out
- Home: greeting by local time, connected-app cards with real status, Upcoming list with the nearest event highlighted, quick Create
- Schedule: Today / Week / Calendar, search, filters (application, type, date)
- Create: natural language ("Doctor appointment on Friday at 2 PM") fills an editable form; ambiguous times are flagged and never saved silently. No AI involved
- Event detail: notes, reminder schedule, follow-up, complete, edit, delete (with confirmation), snooze
- Reminder engine: defaults per type (meeting 15 min, appointment 1 h, deadline 1 day, personal at time, important 1 day + 1 h), customizable; reminders re-time when an event moves, cancel on complete/delete, never fire twice, respect quiet hours, use the chosen timezone
- Notifications: Upcoming / Important / Overdue / Done, with snooze, dismiss, complete
- Cache-first: opens instantly from local cache, refreshes in the background, optimistic writes with an offline outbox that retries; offline and pending-sync banners
- Settings: default reminders, quiet hours, timezone, light/dark/system theme, sync, privacy, delete account
- Duplicate detection (`src/lib/dedupe.ts`) is implemented and tested; it will matter once providers deliver events (Stage 2)

## Added in the next phase

- **Daily overview** on Home: next up, plus the few things that need attention (overdue, deadlines within 3 days, important, pinned, to-do today), each with one-tap complete and a ⋯ menu. No charts or statistics.
- **Quick actions** (⋯ on any item): complete, reschedule (1 hour / tonight / tomorrow / next week), snooze, pin, open original, edit, delete. Items from other apps are never edited by Remindly; you are sent to the original instead.
- **Recurring reminders**: daily, weekdays, weekly, monthly ("every weekday at 9" works in quick add). Completing one moves it to the next occurrence and keeps its reminders. Times keep the local clock across DST.
- **Inbox** (was Notifications): Important / Upcoming / Needs attention / Completed / Archived, with Archive and Restore.
- **Universal search** (Home, sidebar): events of every type, past included, and alerts. Every word must match; type filters are Pro.
- **Conflict detection** (Pro): overlapping meetings and appointments, with free same-day slots. Only items created in Remindly can be moved, and only after you confirm.
- **Assistant** (built, switched off for now; flip `ASSISTANT_ENABLED` in `src/lib/features.ts`): answers from your saved schedule with plain rules, on the device. No AI model, nothing sent anywhere, nothing invented. Reminder changes are proposed and applied only after you confirm. Daily briefing and conflict answers are Pro.
- **Remindly Pro**: one paid tier. Free keeps reminder reliability, schedule, overview, notifications and manual tasks. There is **no billing yet**: in "this device" mode a clearly labelled preview switch turns Pro on locally; with Supabase the plan comes from the `subscriptions` table, which clients can read but never write (migration `0002_phase2.sql`). A payment webhook will write it.
- **Browser alerts**: system notifications while the app is open in a background tab (opt-in in Settings).

### Work-first layer (activity from connected apps)

Remindly now models what happens in your work and school apps, not just dates.

- **Activity** (`ActivityRow`, table `activities`): assignments, tasks, announcements, files, meetings and direct mentions, each with the app, course/class/project, due date, urgency, a link to the original, and the provider's own id.
- **Work inbox** (Inbox → Work): New / Tasks / Announcements / Files / Meetings / Done. Each card has the app logo, time, context, urgency and change badges (date changed, updated, cancelled), and: Open original, Add to schedule (with the usual reminders; safe to press twice), mark read/unread, save, archive.
- **Assignment tracking**: status is New / Not started / In progress / Done, set by you (or reported by the provider). Overdue is worked out from the date. **Opening an item never marks it done**, and Remindly never claims to have turned work in.
- **Files**: shown by name and app; they open through the provider. Nothing is copied or stored, and there is no in-app preview, because the provider links are the only thing the APIs give us. If an API can't expose a file, it simply isn't listed.
- **Home** leads with: important announcements, work to do, next meeting, new files, then deadlines and personal reminders. The line under the greeting says what's new and what's to do.
- **Alerts**: one alert per change (new, date changed, updated, cancelled). Re-syncing identical data writes and alerts nothing. Per-type switches are in Settings → Alerts.
- **Sync health**: a failed or expired sync shows as failed (banner in Work, error on the app page), never as connected.
- **What each app can and can't do** is written on each app's page (`src/lib/capabilities.ts`), from the providers' documented APIs. Re-check it against the docs when each adapter is built.

**The adapter contract** is `src/lib/sync.ts`. A Stage 2 adapter fetches incrementally (sync token / delta link), returns only relevant `IncomingActivity`, and calls `store.actions.ingestActivities(...)`, then `reportSync(provider, {ok})` or `{ok:false, error, authExpired}`. Merging, dedupe on `(provider, source_id)`, change detection and notification text are done and tested there. Webhooks where the provider offers them, controlled polling otherwise.

Run `supabase/migrations/0003_work_activity.sql` after 0002.

**There is no sample data.** Until a provider is really connected the Work inbox is empty and says so.

### Not built yet, on purpose

- **The provider adapters themselves** (reading Teams, Classroom, Gmail, Outlook, Calendar, Tasks) need OAuth credentials and are Stage 2 and 4. Everything above is ready for them.
- **Zoom, Notion, Trello, Todoist, Slack, Canvas and Moodle** are not in the app: you chose to keep only the Google and Microsoft ecosystems. The model is provider-agnostic, so adding one later is an adapter plus an entry in `providers.ts`.
- **Deadline recognition from email / assignments** needs the Gmail and Classroom connections (Stage 2 and 4). Nothing is faked in the meantime.
- **Alerts while the app is fully closed** need server-side scheduling and push (Stage 3).
- **Free-plan limit of 2 connected applications** is defined (`src/lib/plan.ts`) but cannot be enforced until real connections exist.

Run `supabase/migrations/0002_phase2.sql` after `0001_init.sql` when using Supabase.

## Known limits of Stage 1 (by design)

- **Reminders are delivered while the app is open** (checked every 15 s and when the tab regains focus). Server-side scheduling and device push are **Stage 3**; until then, don't rely on this for time-critical alerts while the app is closed.
- No external integrations, webhooks, or token refresh yet (Stage 2). The `integrations` table, token-column privileges and sync tables are already in the schema.
- App icons are brand-coloured Lucide glyph tiles, not the official logos. Swap in each provider's official mark per its brand guidelines when you add the real integrations.
- 7 apps are listed, only the messy ecosystems (Microsoft Teams, Outlook; Google Calendar, Gmail, Meet, Classroom, Tasks). Other schedule apps are intentionally left out so features aren't duplicated. All show "Not connected"; each lists the stage that will add it.
- Personal items live in the `events` table with `provider = 'personal'`; the `tasks` table is reserved for external task lists (Google Tasks, Stage 4).

## Structure

```
src/lib      pure logic: time (UTC<->zone), parser, reminders, recurrence, dedupe, conflicts, overview, search, assistant, plan, providers
src/state    store (cache, outbox, optimistic writes), auth, app contexts
src/pages    Home, Schedule, EventDetail, Notifications, Settings, AppDetail, Login
supabase/    schema + RLS
```

## Next: Stage 2

Supabase Edge Functions for OAuth (Google Calendar, Microsoft Graph for Outlook and Teams meetings), encrypted token storage and refresh, initial + incremental sync, webhooks with a periodic fallback, cross-provider dedupe in the sync path, and the connect/disconnect/permission-expired flows.

## Deploy to Vercel

`vercel.json` is included so deep links (`/schedule`, `/apps/teams`) and refreshes work. Framework preset: Vite. Build command `npm run build`, output `dist`. For account sync, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Project → Settings → Environment Variables, then redeploy. Without them the app runs in "this device" mode.
