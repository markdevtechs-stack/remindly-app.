import type { UnifiedEvent } from './dedupe'
import { addDays, dayKey } from './time'
import { endMs, isOverdue, startMs } from './select'

export interface Overview {
  next: UnifiedEvent | null
  attention: { ev: UnifiedEvent; reason: 'Overdue' | 'Due soon' | 'Important' | 'Pinned' | 'To do today' }[]
  todayCount: number
}

/** A compact picture of the day: what is next, and the few things that need attention. */
export function buildOverview(events: UnifiedEvent[], now: Date, tz: string, limit = 4): Overview {
  const n = now.getTime()
  const today = dayKey(now, tz)
  const live = events.filter((e) => !e.completed_at)
  const upcoming = live.filter((e) => endMs(e) >= n)
  const upcoming2 = upcoming.filter((e) => !e.source_id?.startsWith('activity:')).sort((a, b) => startMs(a) - startMs(b))
  const next = upcoming.find((e) => e.kind === 'meeting' || e.kind === 'appointment') ?? upcoming[0] ?? null
  const soonKey = addDays(today, 3)

  // an item added to the schedule from an activity is already shown as that activity
  const live2 = live.filter((e) => !e.source_id?.startsWith('activity:'))
  const attention: Overview['attention'] = []
  const used = new Set<string>()
  const add = (ev: UnifiedEvent, reason: Overview['attention'][number]['reason']) => {
    if (used.has(ev.id) || ev.id === next?.id) return
    used.add(ev.id)
    attention.push({ ev, reason })
  }
  live2.filter((e) => isOverdue(e, now)).sort((a, b) => startMs(a) - startMs(b)).forEach((e) => add(e, 'Overdue'))
  upcoming2.filter((e) => e.kind === 'deadline' && dayKey(e.starts_at, tz) <= soonKey).forEach((e) => add(e, 'Due soon'))
  upcoming2.filter((e) => e.important && startMs(e) - n < 48 * 3600000).forEach((e) => add(e, 'Important'))
  upcoming2.filter((e) => e.pinned).forEach((e) => add(e, 'Pinned'))
  upcoming2.filter((e) => (e.kind === 'task' || e.kind === 'reminder') && dayKey(e.starts_at, tz) === today).forEach((e) => add(e, 'To do today'))

  return { next, attention: attention.slice(0, limit), todayCount: upcoming.filter((e) => dayKey(e.starts_at, tz) === today).length }
}
