import type { EventRow, ProviderId } from '../types'

export type UnifiedEvent = EventRow & { alsoIn: ProviderId[] }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const minute = (iso: string) => Math.floor(new Date(iso).getTime() / 60000)

/** Teams meetings often show up in Outlook / Google Calendar too; prefer the richer, non-personal source. */
const RANK: Record<ProviderId, number> = {
  teams: 0, google_meet: 1, outlook: 2, google_calendar: 3, google_classroom: 4,
  gmail: 5, google_tasks: 6, personal: 20,
}

/**
 * Collapse the same real-world event arriving from several sources.
 * Two events are duplicates when they share (provider, source_id), or have the same
 * normalised title and the same start minute while coming from different providers.
 */
export function dedupeEvents(events: EventRow[]): UnifiedEvent[] {
  const groups = new Map<string, EventRow[]>()
  const keyFor = (e: EventRow) => (e.source_id ? `${e.provider}:${e.source_id}` : `id:${e.id}`)

  // step 1: exact source duplicates
  const bySource = new Map<string, EventRow>()
  for (const e of events) {
    const k = keyFor(e)
    const prev = bySource.get(k)
    if (!prev || prev.updated_at < e.updated_at) bySource.set(k, e)
  }
  // step 2: cross-provider fuzzy duplicates
  for (const e of bySource.values()) {
    const k = `${norm(e.title)}|${minute(e.starts_at)}`
    const g = groups.get(k)
    if (g) g.push(e)
    else groups.set(k, [e])
  }
  const out: UnifiedEvent[] = []
  for (const g of groups.values()) {
    if (g.length === 1) {
      out.push({ ...g[0], alsoIn: [] })
      continue
    }
    const providers = new Set(g.map((e) => e.provider))
    if (providers.size === 1) {
      // same provider, different ids: genuinely separate events
      for (const e of g) out.push({ ...e, alsoIn: [] })
      continue
    }
    const sorted = [...g].sort((a, b) => RANK[a.provider] - RANK[b.provider])
    const primary = sorted[0]
    out.push({ ...primary, alsoIn: sorted.slice(1).map((e) => e.provider).filter((p) => p !== primary.provider) })
  }
  return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}
