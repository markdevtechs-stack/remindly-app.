import type { EventRow, NotificationRow, PrefsRow, ReminderRow } from '../types'
import { addDays, dayKey, fmtTime, timeOfDay, zonedToUtc } from './time'

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

export function offsetsFor(ev: Pick<EventRow, 'kind' | 'important' | 'reminder_offsets'>, prefs: Pick<PrefsRow, 'defaults'>): number[] {
  if (ev.reminder_offsets) return [...new Set(ev.reminder_offsets)].sort((a, b) => b - a)
  const list = ev.important ? prefs.defaults.important : prefs.defaults[ev.kind]
  return [...new Set(list)].sort((a, b) => b - a)
}

export interface ReminderPlan {
  upserts: ReminderRow[]
  removes: string[]
}

/**
 * Reconcile the reminders of one event with what they should be now.
 * - creates missing reminders, updates fire times when the event moved
 * - removes obsolete reminders (offset removed, event completed or deleted)
 * - never creates a reminder whose time already passed
 */
export function planReminders(
  ev: EventRow,
  existing: ReminderRow[],
  prefs: Pick<PrefsRow, 'defaults'>,
  now: Date,
): ReminderPlan {
  const mine = existing.filter((r) => r.event_id === ev.id)
  if (ev.deleted_at || ev.completed_at || ev.cancelled_at) {
    return { upserts: [], removes: mine.filter((r) => r.status === 'scheduled').map((r) => r.id) }
  }
  const wanted = offsetsFor(ev, prefs)
  const start = new Date(ev.starts_at).getTime()
  const upserts: ReminderRow[] = []
  const removes: string[] = []
  const seen = new Set<number>()

  for (const r of mine) {
    if (!wanted.includes(r.offset_min) || seen.has(r.offset_min)) {
      if (r.status === 'scheduled') removes.push(r.id)
      continue
    }
    seen.add(r.offset_min)
    const fire = new Date(start - r.offset_min * 60000).toISOString()
    if (fire !== r.fire_at) {
      // the event moved: re-arm this reminder if its new time is still ahead
      if (new Date(fire).getTime() > now.getTime() - 60000) upserts.push({ ...r, fire_at: fire, status: 'scheduled' })
      else if (r.status === 'scheduled') removes.push(r.id)
    }
  }
  for (const off of wanted) {
    if (seen.has(off)) continue
    const fireMs = start - off * 60000
    if (fireMs < now.getTime() - 60000) continue
    upserts.push({
      id: uid(),
      user_id: ev.user_id,
      event_id: ev.id,
      offset_min: off,
      fire_at: new Date(fireMs).toISOString(),
      status: 'scheduled',
      created_at: now.toISOString(),
    })
  }
  return { upserts, removes }
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** If an instant falls inside quiet hours, push it to the moment quiet hours end. */
export function applyQuietHours(fireIso: string, prefs: Pick<PrefsRow, 'quiet_enabled' | 'quiet_start' | 'quiet_end' | 'timezone'>): string {
  if (!prefs.quiet_enabled) return fireIso
  const tz = prefs.timezone
  const fire = new Date(fireIso)
  const cur = toMin(timeOfDay(fire, tz))
  const s = toMin(prefs.quiet_start)
  const e = toMin(prefs.quiet_end)
  if (s === e) return fireIso
  const wraps = s > e
  const inside = wraps ? cur >= s || cur < e : cur >= s && cur < e
  if (!inside) return fireIso
  let key = dayKey(fire, tz)
  if (wraps && cur >= s) key = addDays(key, 1)
  return zonedToUtc(key, prefs.quiet_end, tz).toISOString()
}

export function reminderBody(ev: EventRow, offset: number, tz: string): string {
  const noun = ev.kind === 'meeting' ? 'Meeting' : ev.kind === 'appointment' ? 'Appointment' : ev.kind === 'deadline' ? 'Deadline' : ev.kind === 'task' ? 'Task' : 'Reminder'
  if (offset < 0) return ev.kind === 'deadline' ? `You missed a deadline: ${ev.title}.` : `You missed this. It was at ${fmtTime(ev.starts_at, tz)}.`
  if (offset === 0) return ev.kind === 'meeting' || ev.kind === 'appointment' ? `${noun} starts now.` : `${noun}: ${fmtTime(ev.starts_at, tz)}.`
  const when = offset % 1440 === 0 ? (offset === 1440 ? 'tomorrow' : `in ${offset / 1440} days`) : offset % 60 === 0 ? `in ${offset / 60} hour${offset === 60 ? '' : 's'}` : `in ${offset} minutes`
  if (ev.kind === 'meeting' || ev.kind === 'appointment') return `${noun} starts ${when}.`
  if (ev.kind === 'deadline') return `Your deadline is ${when}.`
  return `${noun} ${when} at ${fmtTime(ev.starts_at, tz)}.`
}

export interface TickResult {
  reminderUpdates: ReminderRow[]
  newNotifications: NotificationRow[]
  notificationUpdates: NotificationRow[]
}

/** Deliver due reminders, wake snoozed notifications. Idempotent: delivered reminders never fire twice. */
export function runTick(
  events: EventRow[],
  reminders: ReminderRow[],
  notifications: NotificationRow[],
  prefs: PrefsRow,
  now: Date,
): TickResult {
  const evById = new Map(events.map((e) => [e.id, e]))
  const haveForReminder = new Set(notifications.map((n) => n.reminder_id).filter(Boolean))
  const out: TickResult = { reminderUpdates: [], newNotifications: [], notificationUpdates: [] }

  for (const r of reminders) {
    if (r.status !== 'scheduled') continue
    const ev = evById.get(r.event_id)
    if (!ev || ev.deleted_at || ev.completed_at) continue
    const due = applyQuietHours(r.fire_at, prefs)
    if (new Date(due).getTime() > now.getTime()) continue
    out.reminderUpdates.push({ ...r, status: 'delivered' })
    const endMs = new Date(ev.ends_at ?? ev.starts_at).getTime()
    // if the event is already over (app was closed), mark delivered without alerting
    // an ordinary alert is pointless once the event is over; a "missed" alert is meant to fire afterwards
    const stale = r.offset_min < 0 ? new Date(due).getTime() < now.getTime() - 2 * 3600000 : endMs < now.getTime() - 5 * 60000
    if (haveForReminder.has(r.id) || stale) continue
    out.newNotifications.push({
      id: uid(),
      user_id: r.user_id,
      event_id: ev.id,
      reminder_id: r.id,
      title: ev.title,
      body: reminderBody(ev, r.offset_min, prefs.timezone),
      status: 'active',
      snoozed_until: null,
      created_at: now.toISOString(),
    })
  }
  for (const n of notifications) {
    if (n.status === 'snoozed' && n.snoozed_until && new Date(n.snoozed_until).getTime() <= now.getTime()) {
      out.notificationUpdates.push({ ...n, status: 'active', snoozed_until: null })
    }
  }
  return out
}
