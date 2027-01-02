import type { ActivityRow, AttendanceRow, CategoryRow, EventRow, HistoryRow, ProviderId } from '../types'
import { addDays, dayKey, daysInMonth, weekdayOfKey, zonedToUtc } from './time'

/* ------------------------------------------------------------------ *
 *  Statistics. Everything here is a pure function of the stored records,
 *  so a number on screen can always be traced back to real rows and
 *  nothing is ever counted twice.
 * ------------------------------------------------------------------ */

export type Period = 'day' | 'week' | 'month' | 'year'

export interface Range {
  start: number // inclusive, ms
  end: number // exclusive, ms
  startKey: string
  label: string
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MON = MONTHS.map((m) => m.slice(0, 3))

const keyParts = (key: string) => key.split('-').map(Number) as [number, number, number]

/** First day of the period that contains `key`. Weeks start on Monday. */
export function periodStartKey(period: Period, key: string): string {
  const [y, m] = keyParts(key)
  if (period === 'day') return key
  if (period === 'week') return addDays(key, -((weekdayOfKey(key) + 6) % 7))
  if (period === 'month') return `${y}-${String(m).padStart(2, '0')}-01`
  return `${y}-01-01`
}

/** First day of the period after the one starting at `startKey`. */
export function nextStartKey(period: Period, startKey: string): string {
  const [y, m] = keyParts(startKey)
  if (period === 'day') return addDays(startKey, 1)
  if (period === 'week') return addDays(startKey, 7)
  if (period === 'month') return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return `${y + 1}-01-01`
}

export function prevStartKey(period: Period, startKey: string): string {
  const [y, m] = keyParts(startKey)
  if (period === 'day') return addDays(startKey, -1)
  if (period === 'week') return addDays(startKey, -7)
  if (period === 'month') return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`
  return `${y - 1}-01-01`
}

export function rangeFor(period: Period, anchorKey: string, tz: string): Range {
  const startKey = periodStartKey(period, anchorKey)
  const endKey = nextStartKey(period, startKey)
  const [y, m, d] = keyParts(startKey)
  let label: string
  if (period === 'day') label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
  else if (period === 'week') {
    const [, em, ed] = keyParts(addDays(endKey, -1))
    label = m === em ? `${MON[m - 1]} ${d} to ${ed}` : `${MON[m - 1]} ${d} to ${MON[em - 1]} ${ed}`
  } else if (period === 'month') label = `${MONTHS[m - 1]} ${y}`
  else label = String(y)
  return { start: zonedToUtc(startKey, '00:00', tz).getTime(), end: zonedToUtc(endKey, '00:00', tz).getTime(), startKey, label }
}

export const ALL_TIME: Range = { start: -Infinity, end: Infinity, startKey: '', label: 'All time' }

/* ------------------------------ items ------------------------------ */

export interface StatItem {
  id: string
  source: 'personal' | 'app'
  kind: string // task | deadline | reminder | assignment | app task
  title: string
  categoryId: string | null
  receivedAt: number
  dueAt: number | null
  completedAt: number | null
  cancelledAt: number | null
  isAssignment: boolean
}

const TASK_KINDS = new Set(['task', 'deadline', 'reminder'])
const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null)

export function categoryForProvider(categories: CategoryRow[], provider: ProviderId): string | null {
  if (provider === 'personal') return null
  return categories.find((c) => !c.archived_at && c.providers.includes(provider as never))?.id ?? null
}

/**
 * Turns events and app activity into one list of things a person has to do.
 * Meetings and appointments are not tasks: they are tracked through attendance.
 */
export function buildItems(events: EventRow[], activities: ActivityRow[], categories: CategoryRow[], history: HistoryRow[]): StatItem[] {
  const out: StatItem[] = []
  for (const e of events) {
    if (e.deleted_at || !TASK_KINDS.has(e.kind)) continue
    if (e.source_id?.startsWith('activity:')) continue // the app activity itself is counted below
    out.push({
      id: e.id,
      source: 'personal',
      kind: e.kind,
      title: e.title,
      categoryId: e.provider === 'personal' ? (e.category_id ?? null) : categoryForProvider(categories, e.provider),
      receivedAt: new Date(e.created_at).getTime(),
      dueAt: new Date(e.starts_at).getTime(),
      completedAt: ms(e.completed_at),
      cancelledAt: ms(e.cancelled_at),
      isAssignment: false,
    })
  }
  // when an app item was finished comes from the log, because its row is touched by reading and saving too
  const doneAt = new Map<string, number>()
  const reopened = new Map<string, number>()
  for (const h of history) {
    if (!h.subject_id) continue
    const t = new Date(h.at).getTime()
    if (h.type === 'completed' && t > (doneAt.get(h.subject_id) ?? 0)) doneAt.set(h.subject_id, t)
    if (h.type === 'reopened' && t > (reopened.get(h.subject_id) ?? 0)) reopened.set(h.subject_id, t)
  }
  for (const a of activities) {
    if (a.type !== 'assignment' && a.type !== 'task') continue
    const finished = a.status === 'completed'
    const logged = doneAt.get(a.id)
    const completedAt = finished ? ((logged && logged > (reopened.get(a.id) ?? 0) ? logged : null) ?? new Date(a.updated_at).getTime()) : null
    out.push({
      id: a.id,
      source: 'app',
      kind: a.type,
      title: a.title,
      categoryId: categoryForProvider(categories, a.provider),
      receivedAt: new Date(a.occurred_at).getTime(),
      dueAt: ms(a.due_at),
      completedAt,
      cancelledAt: a.change === 'cancelled' ? new Date(a.updated_at).getTime() : null,
      isAssignment: a.type === 'assignment',
    })
  }
  return out
}

export const inCategory = <T extends { categoryId: string | null }>(items: T[], cat: string | 'all'): T[] => (cat === 'all' ? items : items.filter((i) => i.categoryId === (cat === 'none' ? null : cat)))

/* ------------------------------ tasks ------------------------------ */

const within = (t: number | null, r: Range) => t !== null && t >= r.start && t < r.end

export interface TaskStats {
  received: number // created by you, uploaded, or received from an app in the period
  completed: number // finished in the period
  cancelled: number
  submitted: number // assignments finished in the period
  remaining: number // still open at the end of the period
  overdue: number // open and past due at the end of the period
  planned: number // items due in the period (or received, when they have no due date) that were not cancelled
  plannedDone: number
  /** planned items finished, as a percentage. null when nothing was planned. Cancelled items are left out. */
  rate: number | null
}

export function taskStats(items: StatItem[], range: Range, asOf: number): TaskStats {
  const at = Math.min(range.end - 1, asOf)
  const open = (i: StatItem) => i.receivedAt <= at && !(i.completedAt !== null && i.completedAt <= at) && !(i.cancelledAt !== null && i.cancelledAt <= at)
  const planned = items.filter((i) => !(i.cancelledAt !== null && i.cancelledAt <= asOf) && within(i.dueAt ?? i.receivedAt, range))
  const plannedDone = planned.filter((i) => i.completedAt !== null && i.completedAt <= asOf).length
  const openNow = items.filter(open)
  return {
    received: items.filter((i) => within(i.receivedAt, range)).length,
    completed: items.filter((i) => within(i.completedAt, range)).length,
    cancelled: items.filter((i) => within(i.cancelledAt, range)).length,
    submitted: items.filter((i) => i.isAssignment && within(i.completedAt, range)).length,
    remaining: openNow.length,
    overdue: openNow.filter((i) => i.dueAt !== null && i.dueAt < at).length,
    planned: planned.length,
    plannedDone,
    rate: planned.length ? Math.round((plannedDone / planned.length) * 100) : null,
  }
}

export interface Bucket {
  label: string
  start: number
  end: number
  created: number
  completed: number
}

/** Created vs completed, one bar per day (week, month), per month (year) or one bar (day). */
export function buckets(items: StatItem[], period: Period, range: Range, tz: string): Bucket[] {
  const starts: { key: string; label: string }[] = []
  const [y, m] = keyParts(range.startKey)
  if (period === 'year') for (let i = 1; i <= 12; i++) starts.push({ key: `${y}-${String(i).padStart(2, '0')}-01`, label: MON[i - 1][0] })
  else if (period === 'month') for (let d = 1; d <= daysInMonth(y, m); d++) starts.push({ key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, label: String(d) })
  else if (period === 'week') for (let i = 0; i < 7; i++) starts.push({ key: addDays(range.startKey, i), label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i] })
  else starts.push({ key: range.startKey, label: 'Today' })
  return starts.map((s, i) => {
    const start = zonedToUtc(s.key, '00:00', tz).getTime()
    const end = i + 1 < starts.length ? zonedToUtc(starts[i + 1].key, '00:00', tz).getTime() : range.end
    const b: Range = { start, end, startKey: s.key, label: s.label }
    return { label: s.label, start, end, created: items.filter((it) => within(it.receivedAt, b)).length, completed: items.filter((it) => within(it.completedAt, b)).length }
  })
}

/** How many of what was received, by kind. */
export function breakdown(items: StatItem[], range: Range): { kind: string; count: number }[] {
  const m = new Map<string, number>()
  for (const i of items) if (within(i.receivedAt, range)) m.set(i.kind, (m.get(i.kind) ?? 0) + 1)
  return [...m].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count)
}

/* ---------------------------- attendance ---------------------------- */

export interface AttendanceStats {
  present: number
  absent: number
  notCounted: number
  total: number
  /** present / (present + absent). Not counted records are left out. null when there is nothing to measure. */
  pct: number | null
  meetingsAttended: number
}

export function attendanceStats(rows: AttendanceRow[], range: Range, cat: string | 'all'): AttendanceStats {
  const r = rows.filter((a) => within(new Date(a.occurred_at).getTime(), range) && (cat === 'all' || a.category_id === (cat === 'none' ? null : cat)))
  const present = r.filter((a) => a.status === 'present').length
  const absent = r.filter((a) => a.status === 'absent').length
  return {
    present,
    absent,
    notCounted: r.filter((a) => a.status === 'not_counted').length,
    total: r.length,
    pct: present + absent ? Math.round((present / (present + absent)) * 100) : null,
    meetingsAttended: r.filter((a) => a.status === 'present' && a.kind === 'meeting').length,
  }
}

/* ------------------------------- recap ------------------------------- */

export interface Recap {
  range: Range
  prev: Range
  tasks: TaskStats
  prevTasks: TaskStats
  attendance: AttendanceStats
  prevAttendance: AttendanceStats
  /** activities recorded: tasks received plus attendance records */
  activities: number
  breakdown: { kind: string; count: number }[]
  buckets: Bucket[]
}

export function recap(params: { items: StatItem[]; attendance: AttendanceRow[]; period: Period; anchorKey: string; tz: string; cat: string | 'all'; asOf: number }): Recap {
  const { period, anchorKey, tz, cat, asOf } = params
  const items = inCategory(params.items, cat)
  const range = rangeFor(period, anchorKey, tz)
  const prev = rangeFor(period, prevStartKey(period, range.startKey), tz)
  const attendance = attendanceStats(params.attendance, range, cat)
  return {
    range,
    prev,
    tasks: taskStats(items, range, asOf),
    prevTasks: taskStats(items, prev, asOf),
    attendance,
    prevAttendance: attendanceStats(params.attendance, prev, cat),
    activities: items.filter((i) => within(i.receivedAt, range)).length + attendance.total,
    breakdown: breakdown(items, range),
    buckets: buckets(items, period, range, tz),
  }
}

export const keyOf = (now: Date, tz: string) => dayKey(now, tz)
