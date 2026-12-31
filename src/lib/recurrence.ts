import type { EventRow, Recurrence } from '../types'
import { addDays, dayKey, timeOfDay, weekdayOfKey, zonedToUtc } from './time'

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  daily: 'Every day',
  weekdays: 'Every weekday',
  weekly: 'Every week',
  monthly: 'Every month',
}

function addMonthKey(key: string, n: number, anchorDay: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(Math.min(anchorDay, last))}`
}

/** The next occurrence strictly after `iso`, on the same local clock time (DST-safe). */
export function nextOccurrence(iso: string, rule: Recurrence, tz: string): string {
  const key = dayKey(iso, tz)
  const time = timeOfDay(iso, tz)
  let nextKey: string
  if (rule === 'daily') nextKey = addDays(key, 1)
  else if (rule === 'weekly') nextKey = addDays(key, 7)
  else if (rule === 'weekdays') {
    nextKey = addDays(key, 1)
    while ([0, 6].includes(weekdayOfKey(nextKey))) nextKey = addDays(nextKey, 1)
  } else nextKey = addMonthKey(key, 1, +key.slice(8))
  return zonedToUtc(nextKey, time, tz).toISOString()
}

/** Advance a recurring event to its first occurrence that is still ahead of `now`. */
/** `once`: always move at least one step, used when the user finishes the current occurrence. */
export function advanceEvent(ev: Pick<EventRow, 'starts_at' | 'ends_at' | 'recurrence'>, now: Date, tz: string, once = false): { starts_at: string; ends_at: string | null } {
  if (!ev.recurrence) return { starts_at: ev.starts_at, ends_at: ev.ends_at }
  const dur = ev.ends_at ? new Date(ev.ends_at).getTime() - new Date(ev.starts_at).getTime() : null
  let s = once ? nextOccurrence(ev.starts_at, ev.recurrence, tz) : ev.starts_at
  for (let i = 0; i < 800 && new Date(s).getTime() <= now.getTime(); i++) s = nextOccurrence(s, ev.recurrence, tz)
  return { starts_at: s, ends_at: dur === null ? null : new Date(new Date(s).getTime() + dur).toISOString() }
}
