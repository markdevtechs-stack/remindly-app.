import { useSyncExternalStore } from 'react'
import type { ActivityRow, EventRow, IntegrationRow, NotificationRow, Plan, PrefsRow, ReminderRow, User, WorkStatus } from '../types'
import { DEFAULT_REMINDERS, DEFAULT_WORK_ALERTS } from '../types'
import { mergeActivities, wantsAlert } from '../lib/sync'
import type { IncomingActivity } from '../lib/sync'
import type { Remote, TableName } from '../lib/supabase'
import { PRO_PREVIEW_ALLOWED } from '../lib/features'
import { offsetsFor, planReminders, runTick, uid } from '../lib/reminders'
import { browserTimezone } from '../lib/time'
import { advanceEvent } from '../lib/recurrence'

export interface AppState {
  hydrated: boolean // false only on a first-ever load with no cache (shows skeletons)
  syncing: boolean
  online: boolean
  lastSynced: string | null
  error: string | null
  pending: number // writes waiting to reach the server
  events: EventRow[]
  reminders: ReminderRow[]
  notifications: NotificationRow[]
  integrations: IntegrationRow[]
  activities: ActivityRow[]
  prefs: PrefsRow
  plan: Plan
  /** device mode only: Pro switched on locally to try the features. Real billing sets the plan on the server. */
  planPreview: boolean
}

type Op = { t: 'put'; table: TableName; row: { id: string } & Record<string, unknown> } | { t: 'del'; table: TableName; id: string }

const TABLES: TableName[] = ['events', 'reminders', 'notifications', 'integrations', 'preferences', 'activities']

export function defaultPrefs(userId: string): PrefsRow {
  return {
    id: userId,
    user_id: userId,
    timezone: browserTimezone(),
    theme: 'system',
    quiet_enabled: false,
    quiet_start: '22:00',
    quiet_end: '07:00',
    defaults: DEFAULT_REMINDERS,
    work_alerts: DEFAULT_WORK_ALERTS,
    updated_at: new Date().toISOString(),
  }
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or unavailable: state still lives in memory */
  }
}

export function createStore(user: User, remote: Remote | null) {
  const k = (name: string) => `remindly:${user.id}:${name}`
  const hasCache = localStorage.getItem(k('prefs')) !== null || localStorage.getItem(k('events')) !== null
  let outbox: Op[] = load(k('outbox'), [])
  const prefs0 = load<PrefsRow | null>(k('prefs'), null)

  let state: AppState = {
    hydrated: hasCache || !remote,
    syncing: false,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    lastSynced: load<string | null>(k('lastSynced'), null),
    error: null,
    pending: outbox.length,
    events: load(k('events'), []),
    reminders: load(k('reminders'), []),
    notifications: load(k('notifications'), []),
    integrations: load(k('integrations'), []),
    activities: load(k('activities'), []),
    prefs: prefs0 ? { ...defaultPrefs(user.id), ...prefs0 } : defaultPrefs(user.id),
    plan: 'free',
    planPreview: false,
  }
  state.planPreview = (!remote || PRO_PREVIEW_ALLOWED) && load<boolean>(k('planPreview'), false)
  state.plan = state.planPreview ? 'pro' : load<Plan>(k('plan'), 'free')
  const deliverHooks = new Set<(n: NotificationRow[]) => void>()
  const listeners = new Set<() => void>()
  const set = (patch: Partial<AppState>) => {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  }
  const persist = () => {
    save(k('events'), state.events)
    save(k('reminders'), state.reminders)
    save(k('notifications'), state.notifications)
    save(k('integrations'), state.integrations)
    save(k('activities'), state.activities)
    save(k('prefs'), state.prefs)
  }

  /* ---------- sync with the server (Supabase mode only) ---------- */
  let flushing = false
  async function flush() {
    if (!remote || flushing || outbox.length === 0 || !navigator.onLine) return
    flushing = true
    try {
      while (outbox.length) {
        const op = outbox[0]
        if (op.t === 'put') await remote.put(op.table, op.row)
        else await remote.del(op.table, op.id)
        outbox = outbox.slice(1)
        save(k('outbox'), outbox)
        set({ pending: outbox.length })
      }
      set({ error: null })
    } catch (e) {
      set({ error: errMsg(e) })
    } finally {
      flushing = false
    }
  }

  /** The plan comes from a server-owned table that clients can read but never write. */
  async function loadPlan() {
    if (!remote) return
    try {
      const rows = await remote.list('subscriptions')
      const plan: Plan = rows.some((r) => r.plan === 'pro' && r.status !== 'canceled') ? 'pro' : 'free'
      save(k('plan'), plan)
      set({ plan: state.planPreview ? 'pro' : plan })
    } catch {
      /* table missing or offline: keep the last known plan */
    }
  }

  async function refresh() {
    if (!remote) return
    if (!navigator.onLine) {
      set({ online: false })
      return
    }
    set({ syncing: true, online: true })
    try {
      await flush()
      if (outbox.length === 0) {
        const [events, reminders, notifications, integrations, prefs, activities] = await Promise.all(TABLES.map((t) => remote.list(t)))
        const p = (prefs[0] as unknown as PrefsRow | undefined) ?? state.prefs
        const now = new Date().toISOString()
        set({
          events: events as unknown as EventRow[],
          reminders: reminders as unknown as ReminderRow[],
          notifications: notifications as unknown as NotificationRow[],
          integrations: integrations as unknown as IntegrationRow[],
          activities: activities as unknown as ActivityRow[],
          prefs: { ...defaultPrefs(user.id), ...p },
          lastSynced: now,
          hydrated: true,
          error: null,
        })
        save(k('lastSynced'), now)
        persist()
        void loadPlan()
        if (!prefs[0]) apply([{ t: 'put', table: 'preferences', row: state.prefs as never }])
      }
    } catch (e) {
      set({ error: errMsg(e), hydrated: true })
    } finally {
      set({ syncing: false })
    }
  }

  /* ---------- writes: optimistic, persisted, queued for the server ---------- */
  function apply(ops: Op[]) {
    if (ops.length === 0) return
    let { events, reminders, notifications, integrations, prefs, activities } = state
    for (const op of ops) {
      if (op.t === 'put') {
        const r = op.row as never
        const upsert = <T extends { id: string }>(list: T[]): T[] => {
          const i = list.findIndex((x) => x.id === op.row.id)
          if (i === -1) return [...list, r]
          const c = list.slice()
          c[i] = r
          return c
        }
        if (op.table === 'events') events = upsert(events)
        else if (op.table === 'reminders') reminders = upsert(reminders)
        else if (op.table === 'notifications') notifications = upsert(notifications)
        else if (op.table === 'integrations') integrations = upsert(integrations)
        else if (op.table === 'activities') activities = upsert(activities)
        else prefs = op.row as unknown as PrefsRow
      } else {
        if (op.table === 'events') {
          events = events.filter((x) => x.id !== op.id)
          reminders = reminders.filter((x) => x.event_id !== op.id)
          notifications = notifications.filter((x) => x.event_id !== op.id)
        } else if (op.table === 'reminders') reminders = reminders.filter((x) => x.id !== op.id)
        else if (op.table === 'notifications') notifications = notifications.filter((x) => x.id !== op.id)
      }
    }
    if (remote) {
      outbox = [...outbox, ...ops]
      save(k('outbox'), outbox)
    }
    set({ events, reminders, notifications, integrations, activities, prefs, pending: outbox.length })
    persist()
    void flush()
  }

  const reminderOps = (ev: EventRow): Op[] => {
    const plan = planReminders(ev, state.reminders, state.prefs, new Date())
    return [
      ...plan.removes.map((id): Op => ({ t: 'del', table: 'reminders', id })),
      ...plan.upserts.map((row): Op => ({ t: 'put', table: 'reminders', row: row as never })),
    ]
  }

  const actions = {
    refresh,
    flush,

    /** Create or update an event and reconcile its reminders in one step. */
    saveEvent(input: Partial<EventRow> & Pick<EventRow, 'title' | 'starts_at' | 'kind'>): EventRow {
      const now = new Date().toISOString()
      const existing = input.id ? state.events.find((e) => e.id === input.id) : undefined
      const ev: EventRow = {
        id: uid(),
        user_id: user.id,
        provider: 'personal',
        source_id: null,
        source_url: null,
        description: null,
        location: null,
        meeting_link: null,
        notes: null,
        ends_at: null,
        all_day: false,
        important: false,
        pinned: false,
        recurrence: null,
        reminder_offsets: null,
        completed_at: null,
        deleted_at: null,
        created_at: now,
        ...existing,
        ...(Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Partial<EventRow>),
        updated_at: now,
      } as EventRow
      const ops: Op[] = [{ t: 'put', table: 'events', row: ev as never }]
      // apply the event first so reminder planning sees it
      const before = state.events
      state = { ...state, events: existing ? before.map((e) => (e.id === ev.id ? ev : e)) : [...before, ev] }
      ops.push(...reminderOps(ev))
      state = { ...state, events: before }
      apply(ops)
      // closes the loop for events whose reminder is due right now
      actions.tick()
      return ev
    },

    deleteEvent(id: string) {
      apply([{ t: 'del', table: 'events', id }])
    },

    setComplete(id: string, done: boolean) {
      const ev = state.events.find((e) => e.id === id)
      if (!ev) return
      const stamp = new Date().toISOString()
      // finishing one occurrence of a repeating item moves it to the next one instead of closing it
      const repeats = done && ev.provider === 'personal' && !!ev.recurrence
      const moved = repeats ? advanceEvent(ev, new Date(), state.prefs.timezone, true) : null
      const next = repeats && moved
        ? { ...ev, ...moved, completed_at: null, updated_at: stamp }
        : { ...ev, completed_at: done ? stamp : null, updated_at: stamp }
      const ops: Op[] = [{ t: 'put', table: 'events', row: next as never }]
      const before = state.events
      state = { ...state, events: before.map((e) => (e.id === id ? next : e)) }
      ops.push(...reminderOps(next))
      state = { ...state, events: before }
      // completing an event also resolves its open notifications
      if (done) {
        for (const n of state.notifications) {
          if (n.event_id === id && (n.status === 'active' || n.status === 'snoozed')) {
            ops.push({ t: 'put', table: 'notifications', row: { ...n, status: 'completed', snoozed_until: null } as never })
          }
        }
      }
      apply(ops)
    },

    setNotification(id: string, status: NotificationRow['status'], snoozedUntil: string | null = null) {
      const n = state.notifications.find((x) => x.id === id)
      if (!n) return
      apply([{ t: 'put', table: 'notifications', row: { ...n, status, snoozed_until: snoozedUntil } as never }])
    },

    /**
     * Called by a provider adapter after a sync. Stores new/changed activity, raises one alert per change,
     * and never writes the same change twice.
     */
    ingestActivities(incoming: IncomingActivity[]) {
      const now = new Date()
      const { upserts, notices } = mergeActivities(state.activities, incoming, user.id, now, uid)
      const alerts: NotificationRow[] = notices
        .filter((n) => wantsAlert(state.prefs, n.activity.type))
        .map((n) => ({
          id: uid(),
          user_id: user.id,
          event_id: null,
          reminder_id: null,
          activity_id: n.activity.id,
          title: n.title,
          body: n.body,
          status: 'active' as const,
          snoozed_until: null,
          created_at: now.toISOString(),
        }))
      apply([
        ...upserts.map((row): Op => ({ t: 'put', table: 'activities', row: row as never })),
        ...alerts.map((row): Op => ({ t: 'put', table: 'notifications', row: row as never })),
      ])
      if (alerts.length) deliverHooks.forEach((cb) => cb(alerts))
      return { stored: upserts.length, alerts: alerts.length }
    },

    /** Record the outcome of a sync. A failed sync is shown as failed, never as connected. */
    reportSync(provider: IntegrationRow['provider'], result: { ok: true } | { ok: false; error: string; authExpired?: boolean }) {
      const cur = state.integrations.find((i) => i.provider === provider)
      const base: IntegrationRow = cur ?? { id: uid(), user_id: user.id, provider, status: 'disconnected', account_label: null, last_synced_at: null, error: null }
      const row: IntegrationRow = result.ok
        ? { ...base, status: 'connected', last_synced_at: new Date().toISOString(), error: null }
        : { ...base, status: result.authExpired ? 'permission_expired' : base.status === 'disconnected' ? 'disconnected' : 'connected', error: result.error }
      apply([{ t: 'put', table: 'integrations', row: row as never }])
    },

    patchActivity(id: string, patch: Partial<Pick<ActivityRow, 'read_at' | 'saved' | 'archived_at' | 'status'>>) {
      const a = state.activities.find((x) => x.id === id)
      if (!a) return
      const next = { ...a, ...patch, updated_at: new Date().toISOString() }
      const ops: Op[] = [{ t: 'put', table: 'activities', row: next as never }]
      // reading or archiving an activity settles its alert
      if (patch.read_at || patch.archived_at || patch.status === 'completed') {
        for (const n of state.notifications) if (n.activity_id === id && (n.status === 'active' || n.status === 'snoozed')) ops.push({ t: 'put', table: 'notifications', row: { ...n, status: 'dismissed', snoozed_until: null } as never })
      }
      apply(ops)
    },
    setActivityRead: (id: string, read: boolean) => actions.patchActivity(id, { read_at: read ? new Date().toISOString() : null }),
    setActivitySaved: (id: string, saved: boolean) => actions.patchActivity(id, { saved }),
    setActivityArchived: (id: string, archived: boolean) => actions.patchActivity(id, { archived_at: archived ? new Date().toISOString() : null }),
    /** The user's own progress. Opening an assignment never changes this. */
    setActivityStatus: (id: string, status: WorkStatus) => actions.patchActivity(id, { status }),

    /** Put an activity's date on the schedule, with the usual reminders. Safe to call twice. */
    addActivityToSchedule(id: string): EventRow | null {
      const a = state.activities.find((x) => x.id === id)
      const when = a?.due_at ?? (a?.type === 'meeting' ? a.occurred_at : null)
      if (!a || !when) return null
      const sourceId = `activity:${a.source_id}`
      const existing = state.events.find((e) => e.provider === a.provider && e.source_id === sourceId && !e.deleted_at)
      const kind = a.type === 'meeting' ? 'meeting' : a.type === 'task' ? 'task' : 'deadline'
      return actions.saveEvent({ id: existing?.id, provider: a.provider, source_id: sourceId, source_url: a.source_url, title: a.title, description: a.context, kind, starts_at: when, important: a.priority === 'high' })
    },

    /** Move a Remindly-created item. Events from other apps are never edited. */
    reschedule(id: string, startsAtIso: string) {
      const ev = state.events.find((e) => e.id === id)
      if (!ev || ev.provider !== 'personal') return false
      const delta = new Date(startsAtIso).getTime() - new Date(ev.starts_at).getTime()
      actions.saveEvent({
        id,
        title: ev.title,
        kind: ev.kind,
        starts_at: new Date(startsAtIso).toISOString(),
        ends_at: ev.ends_at ? new Date(new Date(ev.ends_at).getTime() + delta).toISOString() : null,
        completed_at: null,
      })
      // a moved event gets a fresh alert, so its old notifications are resolved
      for (const n of state.notifications) if (n.event_id === id && n.status === 'active') actions.setNotification(n.id, 'dismissed')
      return true
    },

    setPinned(id: string, pinned: boolean) {
      const ev = state.events.find((e) => e.id === id)
      if (!ev) return
      apply([{ t: 'put', table: 'events', row: { ...ev, pinned, updated_at: new Date().toISOString() } as never }])
    },

    /** Add one reminder offset to an event (used by the assistant after the user confirms). */
    addReminderOffset(id: string, offset: number) {
      const ev = state.events.find((e) => e.id === id)
      if (!ev) return false
      const cur = offsetsFor(ev, state.prefs)
      actions.saveEvent({ ...ev, reminder_offsets: [...new Set([...cur, offset])].sort((a, b) => b - a) })
      return true
    },

    setPlanPreview(on: boolean) {
      if (remote && !PRO_PREVIEW_ALLOWED) return // with a real account the plan can only come from the server
      save(k('planPreview'), on)
      set({ planPreview: on, plan: on ? 'pro' : 'free' })
    },

    onDeliver(cb: (n: NotificationRow[]) => void) {
      deliverHooks.add(cb)
      return () => void deliverHooks.delete(cb)
    },

    savePrefs(patch: Partial<PrefsRow>) {
      const next = { ...state.prefs, ...patch, updated_at: new Date().toISOString() }
      apply([{ t: 'put', table: 'preferences', row: next as never }])
      // timezone or default changes affect upcoming reminders
      if (patch.timezone !== undefined || patch.defaults !== undefined) {
        const ops: Op[] = []
        for (const ev of state.events) ops.push(...reminderOps(ev))
        apply(ops)
      }
    },

    /** Deliver due reminders. Safe to call as often as you like. */
    tick(now = new Date()) {
      const r = runTick(state.events, state.reminders, state.notifications, state.prefs, now)
      const ops: Op[] = [
        ...r.reminderUpdates.map((row): Op => ({ t: 'put', table: 'reminders', row: row as never })),
        ...r.newNotifications.map((row): Op => ({ t: 'put', table: 'notifications', row: row as never })),
        ...r.notificationUpdates.map((row): Op => ({ t: 'put', table: 'notifications', row: row as never })),
      ]
      apply(ops)
      if (r.newNotifications.length) deliverHooks.forEach((cb) => cb(r.newNotifications))
    },

    /** Remove every locally stored byte for this user (used by sign-out wipe and account deletion). */
    wipeLocal() {
      for (const name of [...TABLES, 'outbox', 'lastSynced', 'plan', 'planPreview']) localStorage.removeItem(k(name))
    },
  }

  const onOnline = () => {
    set({ online: true })
    void refresh()
  }
  const onOffline = () => set({ online: false })
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  return {
    getState: () => state,
    subscribe: (l: () => void) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    actions,
    destroy() {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    },
  }
}

export type Store = ReturnType<typeof createStore>

function errMsg(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return 'Sync failed'
}

export function useStoreState<T>(store: Store, selector: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()))
}
