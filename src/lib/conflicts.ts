import type { UnifiedEvent } from './dedupe'
import { addDays, dayKey, zonedToUtc } from './time'

export interface Conflict {
  a: UnifiedEvent
  b: UnifiedEvent
  overlapMin: number
  /** the item the user could move: only items created in Remindly (we never edit other apps' events) */
  movable: UnifiedEvent | null
  /** free start times (ISO) on the same day for the movable item, nearest first */
  suggestions: string[]
}

const MIN = 60000
const DEFAULT_LEN = 60 * MIN

/** Only timed meetings and appointments can clash. Deadlines, tasks and reminders are points in time. */
export function interval(e: UnifiedEvent): [number, number] | null {
  if (e.all_day || e.completed_at || (e.kind !== 'meeting' && e.kind !== 'appointment')) return null
  const s = new Date(e.starts_at).getTime()
  const end = e.ends_at ? new Date(e.ends_at).getTime() : s + DEFAULT_LEN
  if (end <= s || end - s > 12 * 60 * MIN) return null
  return [s, end]
}

export function findConflicts(events: UnifiedEvent[], now: Date, tz: string): Conflict[] {
  const timed = events
    .map((e) => ({ e, iv: interval(e) }))
    .filter((x): x is { e: UnifiedEvent; iv: [number, number] } => x.iv !== null && x.iv[1] > now.getTime())
    .sort((x, y) => x.iv[0] - y.iv[0])
  const out: Conflict[] = []
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const A = timed[i]
      const B = timed[j]
      if (B.iv[0] >= A.iv[1]) break // sorted by start: nothing later can overlap A
      const overlap = Math.min(A.iv[1], B.iv[1]) - B.iv[0]
      if (overlap <= 0) continue
      const movableX = B.e.provider === 'personal' ? B : A.e.provider === 'personal' ? A : null
      const others = timed.filter((t) => t.e.id !== movableX?.e.id)
      out.push({
        a: A.e,
        b: B.e,
        overlapMin: Math.round(overlap / MIN),
        movable: movableX ? movableX.e : null,
        suggestions: movableX ? freeSlots(movableX.iv, others.map((t) => t.iv), now, tz) : [],
      })
    }
  }
  return out
}

/** Free slots of the same length, same day, 08:00-20:00 local, on a 30 minute grid. */
export function freeSlots(iv: [number, number], busy: [number, number][], now: Date, tz: string, max = 3): string[] {
  const len = iv[1] - iv[0]
  const key = dayKey(new Date(iv[0]), tz)
  const open = zonedToUtc(key, '08:00', tz).getTime()
  const close = zonedToUtc(key, '20:00', tz).getTime()
  const found: number[] = []
  for (let t = open; t + len <= close; t += 30 * MIN) {
    if (t < now.getTime()) continue
    if (busy.some(([s, e]) => t < e && s < t + len)) continue
    if (Math.abs(t - iv[0]) < MIN) continue // the slot it is already in
    found.push(t)
  }
  found.sort((x, y) => Math.abs(x - iv[0]) - Math.abs(y - iv[0]))
  return found.slice(0, max).sort((x, y) => x - y).map((t) => new Date(t).toISOString())
}

export const nextDayKey = (key: string) => addDays(key, 1)
