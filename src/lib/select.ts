import type { EventRow, Kind } from '../types'
import { addDays, dayKey } from './time'

export type Label = { text: 'Starting soon' | 'Now' | 'Today' | 'Tomorrow' | 'Overdue' | 'Completed'; tone: 'accent' | 'neutral' | 'error' | 'success' | 'warning' } | null

const OVERDUE_KINDS: Kind[] = ['task', 'deadline', 'reminder']

export const endMs = (e: EventRow) => new Date(e.ends_at ?? e.starts_at).getTime()
export const startMs = (e: EventRow) => new Date(e.starts_at).getTime()

export function isOverdue(e: EventRow, now: Date): boolean {
  return e.provider === 'personal' && !e.completed_at && OVERDUE_KINDS.includes(e.kind) && startMs(e) < now.getTime()
}

/** An event that is still relevant: not completed, and not finished yet. */
export function isUpcoming(e: EventRow, now: Date): boolean {
  if (e.completed_at) return false
  return endMs(e) >= now.getTime()
}

export function statusLabel(e: EventRow, now: Date, tz: string): Label {
  if (e.completed_at) return { text: 'Completed', tone: 'success' }
  if (isOverdue(e, now)) return { text: 'Overdue', tone: 'error' }
  const s = startMs(e)
  const n = now.getTime()
  if (s > n && s - n <= 60 * 60000) return { text: 'Starting soon', tone: 'accent' }
  if (s <= n && endMs(e) >= n && e.ends_at) return { text: 'Now', tone: 'accent' }
  const today = dayKey(now, tz)
  const k = dayKey(e.starts_at, tz)
  if (k === today) return { text: 'Today', tone: 'neutral' }
  if (k === addDays(today, 1)) return { text: 'Tomorrow', tone: 'neutral' }
  return null
}

export function groupByDay<T extends EventRow>(events: T[], tz: string): { key: string; items: T[] }[] {
  const out: { key: string; items: T[] }[] = []
  for (const e of events) {
    const k = dayKey(e.starts_at, tz)
    const last = out[out.length - 1]
    if (last && last.key === k) last.items.push(e)
    else out.push({ key: k, items: [e] })
  }
  return out
}

export function dayHeading(key: string, today: string): string {
  if (key === today) return 'Today'
  if (key === addDays(today, 1)) return 'Tomorrow'
  if (key === addDays(today, -1)) return 'Yesterday'
  return ''
}
