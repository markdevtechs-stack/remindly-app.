import { useSyncExternalStore } from 'react'
import type { ActivityRow, AttendanceRow, AttendanceStatus, CategoryRow, EventRow, HistoryRow, HistoryType, IntegrationRow, NotificationRow, Plan, PrefsRow, ReminderRow, User, WorkStatus } from '../types'
import { DEFAULT_CATEGORIES, DEFAULT_REMINDERS, DEFAULT_WORK_ALERTS } from '../types'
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
  categories: CategoryRow[]
  attendance: AttendanceRow[]
  history: HistoryRow[]
  prefs: PrefsRow
  plan: Plan
  /** device mode only: Pro switched on locally to try the features. Real billing sets the plan on the server. */
  planPreview: boolean
}

type Op = { t: 'put'; table: TableName; row: { id: string } & Record<string, unknown> } | { t: 'del'; table: TableName; id: string }

const TABLES: TableName[] = ['events', 'reminders', 'notifications', 'integrations', 'preferences', 'activities']
/** Added later (migration 0004). If the server does not have them yet, the app keeps working and holds these records on the device. */
const OPTIONAL_TABLES = ['track_categories', 'attendance', 'history'] as const
const OPTIONAL_KEY = { track_categories: 'categories', attendance: 'attendance', history: 'history' } as const

/** A stable uuid for a built-in category, so two devices that create it at the same time make the same row. */
function stableId(seed: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0')
  const a = hex(h1) + hex(h2) + hex(Math.imul(h1 ^ h2, 2246822507)) + hex(Math.imul(h2 ^ h1, 3266489909))
  return `${a.slice(0, 8)}-${a.slice(8, 12)}-4${a.slice(13, 16)}-a${a.slice(17, 20)}-${a.slice(20, 32)}`
}

const isMissing = (e: unknown) => /schema cache|does not exist|could not find|relation .* does not exist/i.test(e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : '')
/** Columns added in 0004 are only sent once they carry a value, so older databases keep accepting events. */
const sanitize = (table: TableName, row: Record<string, unknown>) => {
  if (table !== 'events') return row
  const r = { ...row }
  if (r.category_id == null) delete r.category_id
  if (r.cancelled_at == null) delete r.cancelled_at
  return r
}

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
    categories: load(k('categories'), []),
    attendance: load(k('attendance'), []),
    history: load(k('history'), []),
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
    save(k('categories'), state.categories)
    save(k('attendance'), state.attendance)
    save(k('history'), state.history)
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
        try {
          if (op.t === 'put') await remote.put(op.table, sanitize(op.table, op.row))
          else await remote.del(op.table, op.id)
        } catch (e) {
          // a table from a newer migration is not on the server yet: keep the record on this device and move on
          if ((OPTIONAL_TABLES as readonly string[]).includes(op.table) && isMissing(e)) save(k('dirtyOptional'), true)
          else throw e
        }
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
        const optional: Partial<Record<(typeof OPTIONAL_TABLES)[number], Record<string, unknown>[]>> = {}
        for (const t of OPTIONAL_TABLES) {
          try {
            optional[t] = await remote.list(t)
          } catch (e) {
            if (!isMissing(e)) throw e
          }
        }
        // records kept on the device while the server had no table for them go up now
        const catchUp: Op[] = []
        const fromServer = <T extends { id: string }>(t: (typeof OPTIONAL_TABLES)[number]): T[] => {
          const remoteRows = optional[t] as unknown as T[] | undefined
          const local = state[OPTIONAL_KEY[t]] as unknown as T[]
          if (!remoteRows) return local
          if (!load<boolean>(k('dirtyOptional'), false)) return remoteRows
          const have = new Set(remoteRows.map((r) => r.id))
          const extra = local.filter((r) => !have.has(r.id))
          for (const r of extra) catchUp.push({ t: 'put', table: t, row: r as never })
          return [...remoteRows, ...extra]
        }
        const categories = fromServer<CategoryRow>('track_categories')
        const attendance = fromServer<AttendanceRow>('attendance')
        const history = fromServer<HistoryRow>('history')
        if (catchUp.length) {
          localStorage.removeItem(k('dirtyOptional'))
          outbox = [...outbox, ...catchUp]
          save(k('outbox'), outbox)
        }
        const p = (prefs[0] as unknown as PrefsRow | undefined) ?? state.prefs
        const now = new Date().toISOString()
        set({
          events: events as unknown as EventRow[],
          reminders: reminders as unknown as ReminderRow[],
          notifications: notifications as unknown as NotificationRow[],
          integrations: integrations as unknown as IntegrationRow[],
          activities: activities as unknown as ActivityRow[],
          categories,
          attendance,
          history,
          prefs: { ...defaultPrefs(user.id), ...p },
          lastSynced: now,
          hydrated: true,
          error: null,
        })
        save(k('lastSynced'), now)
        persist()
        void loadPlan()
        if (!prefs[0]) apply([{ t: 'put', table: 'preferences', row: state.prefs as never }])
        if (catchUp.length) void flush()
        actions.ensureCategories()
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
    let { events, reminders, notifications, integrations, prefs, activities, categories, attendance, history } = state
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
        else if (op.table === 'track_categories') categories = upsert(categories)
        else if (op.table === 'attendance') attendance = upsert(attendance)
        else if (op.table === 'history') history = upsert(history)
        else prefs = op.row as unknown as PrefsRow
      } else {
        if (op.table === 'events') {
          events = events.filter((x) => x.id !== op.id)
          reminders = reminders.filter((x) => x.event_id !== op.id)
          notifications = notifications.filter((x) => x.event_id !== op.id)
        } else if (op.table === 'reminders') reminders = reminders.filter((x) => x.id !== op.id)
        else if (op.table === 'notifications') notifications = notifications.filter((x) => x.id !== op.id)
        else if (op.table === 'attendance') attendance = attendance.filter((x) => x.id !== op.id)
        else if (op.table === 'track_categories') categories = categories.filter((x) => x.id !== op.id)
      }
    }
    if (remote) {
      outbox = [...outbox, ...ops]
      save(k('outbox'), outbox)
    }
    set({ events, reminders, notifications, integrations, activities, categories, attendance, history, prefs, pending: outbox.length })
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

  /** One log line. The id is built from what happened, so logging the same moment twice is a no-op. */
  const logOp = (type: HistoryType, subjectId: string | null, title: string, categoryId: string | null, at: string, detail: string | null = null, key = at): Op => ({
    t: 'put',
    table: 'history',
    row: { id: `${type}:${subjectId ?? 'x'}:${key}`, user_id: user.id, at, type, subject_id: subjectId, title, category_id: categoryId, detail } as never,
  })
  const logId = (op: Op) => (op.t === 'put' ? (op.row as unknown as { id: string }).id : op.id)
  const hasLog = (id: string) => state.history.some((h) => h.id === id)

  const actions = {
    refresh,
    flush,

    /** Creates the built-in categories once. Safe to call any time: the ids are fixed, so nothing is duplicated. */
    ensureCategories() {
      if (state.categories.length > 0 || (remote && !state.hydrated)) return
      const now = new Date().toISOString()
      apply(
        DEFAULT_CATEGORIES.map((c): Op => ({
          t: 'put',
          table: 'track_categories',
          row: { id: stableId(`${user.id}:${c.name}`), user_id: user.id, name: c.name, color: c.color, providers: c.providers, archived_at: null, created_at: now, updated_at: now } as never,
        })),
      )
    },

    saveCategory(input: Partial<CategoryRow> & Pick<CategoryRow, 'name'>): CategoryRow {
      const now = new Date().toISOString()
      const existing = input.id ? state.categories.find((c) => c.id === input.id) : undefined
      const row: CategoryRow = { id: uid(), user_id: user.id, color: '#3b82f6', providers: [], archived_at: null, created_at: now, ...existing, ...input, name: input.name.trim(), updated_at: now } as CategoryRow
      apply([{ t: 'put', table: 'track_categories', row: row as never }])
      return row
    },
    setCategoryArchived(id: string, archived: boolean) {
      const c = state.categories.find((x) => x.id === id)
      if (c) actions.saveCategory({ ...c, archived_at: archived ? new Date().toISOString() : null })
    },

    /** Add or correct an attendance record. Editing never creates a second one. */
    saveAttendance(input: Partial<AttendanceRow> & Pick<AttendanceRow, 'title' | 'occurred_at' | 'status'>): AttendanceRow {
      const now = new Date().toISOString()
      const existing = input.id
        ? state.attendance.find((a) => a.id === input.id)
        : input.event_id
          ? state.attendance.find((a) => a.event_id === input.event_id)
          : undefined
      const row: AttendanceRow = { id: uid(), user_id: user.id, category_id: null, kind: 'other', description: null, event_id: null, created_at: now, ...existing, ...(Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Partial<AttendanceRow>), updated_at: now } as AttendanceRow
      const changed = !existing || existing.status !== row.status
      apply([
        { t: 'put', table: 'attendance', row: row as never },
        ...(changed ? [logOp('attendance', row.id, row.title, row.category_id, now, row.status)] : []),
      ])
      return row
    },
    deleteAttendance(id: string) {
      apply([{ t: 'del', table: 'attendance', id }])
    },

    /** One tap: record whether you attended a scheduled meeting or appointment. */
    markAttendance(eventId: string, status: AttendanceStatus) {
      const ev = state.events.find((e) => e.id === eventId)
      if (!ev) return null
      return actions.saveAttendance({ event_id: eventId, title: ev.title, occurred_at: ev.starts_at, status, kind: ev.kind === 'meeting' ? 'meeting' : ev.kind === 'appointment' ? 'appointment' : 'event', category_id: ev.category_id ?? null })
    },

    /** Record something finished outside the app (an offline task, a submission made elsewhere). */
    logCompleted(input: { title: string; at: string; category_id: string | null; kind?: 'task' | 'deadline' }) {
      const ev = actions.saveEvent({ title: input.title, kind: input.kind ?? 'task', starts_at: input.at, category_id: input.category_id, completed_at: input.at, created_at: input.at, reminder_offsets: [] })
      return ev
    },

    /** Cancel (or restore) a Remindly item. Cancelled items stay in history and never count against you. */
    setCancelled(id: string, cancelled: boolean) {
      const ev = state.events.find((e) => e.id === id)
      if (!ev) return
      const stamp = new Date().toISOString()
      const next = { ...ev, cancelled_at: cancelled ? stamp : null, updated_at: stamp }
      const ops: Op[] = [{ t: 'put', table: 'events', row: next as never }]
      const before = state.events
      state = { ...state, events: before.map((e) => (e.id === id ? next : e)) }
      ops.push(...reminderOps(next))
      state = { ...state, events: before }
      if (cancelled) {
        for (const n of state.notifications) if (n.event_id === id && (n.status === 'active' || n.status === 'snoozed')) ops.push({ t: 'put', table: 'notifications', row: { ...n, status: 'dismissed', snoozed_until: null } as never })
        ops.push(logOp('cancelled', id, ev.title, ev.category_id ?? null, stamp))
      } else ops.push(logOp('reopened', id, ev.title, ev.category_id ?? null, stamp, 'Restored'))
      apply(ops)
    },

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
      if (!ev.source_id?.startsWith('activity:')) {
        const fields = ['title', 'starts_at', 'ends_at', 'kind', 'notes', 'location', 'category_id', 'recurrence'] as const
        if (!existing) ops.push(logOp(ev.provider === 'personal' ? 'created' : 'received', ev.id, ev.title, ev.category_id ?? null, now, ev.kind, `c`))
        else if (fields.some((f) => (existing[f] ?? null) !== (ev[f] ?? null))) ops.push(logOp('edited', ev.id, ev.title, ev.category_id ?? null, now))
      }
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
      const ev = state.events.find((e) => e.id === id)
      apply([{ t: 'del', table: 'events', id }, ...(ev ? [logOp('deleted', id, ev.title, ev.category_id ?? null, new Date().toISOString())] : [])])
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
      // a repeating item keeps going, so the occurrence you just finished is kept as its own finished record
      if (repeats && moved) ops.push({ t: 'put', table: 'events', row: { ...ev, id: uid(), recurrence: null, completed_at: stamp, created_at: stamp, updated_at: stamp, pinned: false } as never })
      ops.push(logOp(done ? 'completed' : 'reopened', id, ev.title, ev.category_id ?? null, stamp))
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
      const logs: Op[] = []
      for (const row of upserts) {
        const before = state.activities.find((x) => x.id === row.id)
        if (!before && ['assignment', 'task', 'meeting'].includes(row.type)) logs.push(logOp('received', row.id, row.title, null, now.toISOString(), row.context, 'r'))
        if (row.change === 'cancelled' && before?.change !== 'cancelled') logs.push(logOp('cancelled', row.id, row.title, null, now.toISOString()))
      }
      apply([
        ...logs,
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
      if (patch.status && (patch.status === 'completed') !== (a.status === 'completed')) ops.push(logOp(patch.status === 'completed' ? 'completed' : 'reopened', id, a.title, null, next.updated_at))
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
      // a deadline that passed while still open is written to history once (recent ones only)
      const nowMs = now.getTime()
      for (const e of state.events) {
        if (e.kind !== 'deadline' || e.completed_at || e.cancelled_at || e.deleted_at) continue
        const t = new Date(e.starts_at).getTime()
        if (t > nowMs || t < nowMs - 30 * 86400000) continue
        const op = logOp('deadline', e.id, e.title, e.category_id ?? null, e.starts_at, null, e.starts_at)
        if (!hasLog(logId(op))) ops.push(op)
      }
      for (const a of state.activities) {
        if (a.type !== 'assignment' || a.status === 'completed' || a.change === 'cancelled' || !a.due_at) continue
        const t = new Date(a.due_at).getTime()
        if (t > nowMs || t < nowMs - 30 * 86400000) continue
        const op = logOp('deadline', a.id, a.title, null, a.due_at, a.context, a.due_at)
        if (!hasLog(logId(op))) ops.push(op)
      }
      apply(ops)
      if (r.newNotifications.length) deliverHooks.forEach((cb) => cb(r.newNotifications))
    },

    /** Remove every locally stored byte for this user (used by sign-out wipe and account deletion). */
    wipeLocal() {
      for (const name of [...TABLES, 'categories', 'attendance', 'history', 'dirtyOptional', 'outbox', 'lastSynced', 'plan', 'planPreview']) localStorage.removeItem(k(name))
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
