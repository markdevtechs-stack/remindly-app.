import type { EventRow, Kind, NotificationRow } from '../types'
import { KIND_LABEL } from '../types'
import { PROVIDERS } from './providers'

export type Hit =
  | { type: 'event'; ev: EventRow; score: number }
  | { type: 'update'; n: NotificationRow; ev: EventRow | null; score: number }

export interface SearchOpts {
  kind?: Kind | 'update' | 'all'
  includePast?: boolean
}

const norm = (s: string) => s.toLowerCase()

/** Every word typed must appear somewhere in the item. Titles count more than notes. */
export function searchAll(events: EventRow[], notifications: NotificationRow[], query: string, now: Date, opts: SearchOpts = {}): Hit[] {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const kind = opts.kind ?? 'all'
  const includePast = opts.includePast ?? true
  const hits: Hit[] = []
  const byId = new Map(events.map((e) => [e.id, e]))

  if (kind !== 'update') {
    for (const e of events) {
      if (e.deleted_at) continue
      if (kind !== 'all' && e.kind !== kind) continue
      const end = new Date(e.ends_at ?? e.starts_at).getTime()
      if (!includePast && end < now.getTime()) continue
      const title = norm(e.title)
      const rest = norm(`${e.location ?? ''} ${e.description ?? ''} ${e.notes ?? ''} ${KIND_LABEL[e.kind]} ${PROVIDERS[e.provider]?.name ?? ''}`)
      if (!words.every((w) => title.includes(w) || rest.includes(w))) continue
      let score = words.reduce((s, w) => s + (title.includes(w) ? 3 : 1), 0)
      if (end >= now.getTime() && !e.completed_at) score += 2
      if (e.pinned) score += 1
      hits.push({ type: 'event', ev: e, score })
    }
  }
  if (kind === 'all' || kind === 'update') {
    for (const n of notifications) {
      const text = norm(`${n.title} ${n.body}`)
      if (!words.every((w) => text.includes(w))) continue
      hits.push({ type: 'update', n, ev: byId.get(n.event_id ?? '') ?? null, score: 1 })
    }
  }
  return hits.sort((a, b) => b.score - a.score || (a.type === 'event' && b.type === 'event' ? a.ev.starts_at.localeCompare(b.ev.starts_at) : 0))
}
