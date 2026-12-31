import type { ActivityChange, ActivityRow, ActivityType, PrefsRow, ProviderId, WorkStatus } from '../types'
import { PROVIDERS } from './providers'

/**
 * The contract every provider adapter (Stage 2+) fulfils.
 * An adapter talks to the provider's official API with the user's OAuth grant, keeps its own incremental
 * cursor (sync token, delta link, page token), and returns ONLY activity that matters for work, school,
 * schedule or tasks. Ordinary chat and mail are not activity and must not be returned.
 */
export interface IncomingActivity {
  provider: Exclude<ProviderId, 'personal'>
  /** the provider's own id; together with `provider` it is the dedupe key */
  source_id: string
  source_url: string | null
  type: ActivityType
  title: string
  description?: string | null
  context?: string | null
  due_at?: string | null
  occurred_at: string
  priority?: 'normal' | 'high'
  /** set only when the provider itself reports progress (e.g. turned in); never inferred from the user opening it */
  status?: WorkStatus | null
  file_name?: string | null
  file_url?: string | null
  cancelled?: boolean
}

export interface Notice {
  activity: ActivityRow
  title: string
  body: string
}

const norm = (v: string | null | undefined) => (v ?? '').trim()
const sameInstant = (a: string | null | undefined, b: string | null | undefined) => (a ? new Date(a).getTime() : null) === (b ? new Date(b).getTime() : null)

/**
 * Fold a batch from a provider into what is stored.
 * - the same (provider, source_id) is never stored twice, and the same change never notifies twice
 * - a deadline/time change, cancellation or edited instructions resurfaces the item as unread and notifies once
 * - the user's own state (saved, progress) survives; nothing is ever deleted here
 */
export function mergeActivities(existing: ActivityRow[], incoming: IncomingActivity[], userId: string, now: Date, makeId: () => string): { upserts: ActivityRow[]; notices: Notice[] } {
  const byKey = new Map(existing.map((a) => [`${a.provider}:${a.source_id}`, a]))
  const latest = new Map<string, IncomingActivity>()
  for (const i of incoming) latest.set(`${i.provider}:${i.source_id}`, i) // a batch may repeat an item: last one wins
  const stamp = now.toISOString()
  const upserts: ActivityRow[] = []
  const notices: Notice[] = []

  for (const [key, inc] of latest) {
    const cur = byKey.get(key)
    if (!cur) {
      if (inc.cancelled) continue // never seen and already cancelled: nothing to tell the user
      const row: ActivityRow = {
        id: makeId(),
        user_id: userId,
        provider: inc.provider,
        source_id: inc.source_id,
        source_url: inc.source_url,
        type: inc.type,
        title: inc.title,
        description: inc.description ?? null,
        context: inc.context ?? null,
        due_at: inc.due_at ?? null,
        occurred_at: inc.occurred_at,
        priority: inc.priority ?? 'normal',
        status: inc.type === 'assignment' || inc.type === 'task' ? inc.status ?? 'new' : null,
        file_name: inc.file_name ?? null,
        file_url: inc.file_url ?? null,
        change: 'new',
        read_at: null,
        saved: false,
        archived_at: null,
        created_at: stamp,
        updated_at: stamp,
      }
      upserts.push(row)
      notices.push({ activity: row, ...noticeText(row, 'new') })
      continue
    }

    let change: ActivityChange | null = null
    if (inc.cancelled && cur.change !== 'cancelled') change = 'cancelled'
    else if (!inc.cancelled && !sameInstant(cur.due_at, inc.due_at ?? null)) change = 'rescheduled'
    else if (!inc.cancelled && (norm(cur.title) !== norm(inc.title) || norm(cur.description) !== norm(inc.description) || norm(cur.file_url) !== norm(inc.file_url))) change = 'updated'

    const providerDone = inc.status === 'completed' && cur.status !== 'completed'
    if (!change && !providerDone && cur.source_url === inc.source_url) continue // nothing new: no write, no notice

    const next: ActivityRow = {
      ...cur,
      source_url: inc.source_url ?? cur.source_url,
      title: inc.title,
      description: inc.description ?? null,
      context: inc.context ?? cur.context,
      due_at: inc.due_at ?? null,
      priority: inc.priority ?? cur.priority,
      file_name: inc.file_name ?? cur.file_name,
      file_url: inc.file_url ?? null,
      status: providerDone ? 'completed' : cur.status,
      updated_at: stamp,
    }
    if (change) {
      next.change = change
      next.read_at = null // it matters again
      next.archived_at = null
      notices.push({ activity: next, ...noticeText(next, change) })
    }
    upserts.push(next)
  }
  return { upserts, notices }
}

export function noticeText(a: ActivityRow, change: ActivityChange): { title: string; body: string } {
  const app = PROVIDERS[a.provider].name
  const detail = a.context ? `${a.title} · ${a.context}` : a.title
  if (change === 'cancelled') return { title: a.type === 'meeting' ? `Meeting cancelled in ${app}` : `Cancelled in ${app}`, body: detail }
  if (change === 'rescheduled') return { title: a.type === 'meeting' ? `Meeting schedule changed in ${app}` : a.type === 'assignment' || a.type === 'task' ? `Deadline changed in ${app}` : `Time changed in ${app}`, body: detail }
  if (change === 'updated') return { title: a.type === 'assignment' ? `Assignment updated in ${app}` : `Updated in ${app}`, body: detail }
  const t = { assignment: `New assignment in ${app}`, task: `You have a new task in ${app}`, announcement: `New announcement in ${app}`, file: `New file in ${app}`, meeting: `New meeting in ${app}`, mention: `You were mentioned in ${app}` }[a.type]
  return { title: t, body: a.type === 'file' && a.file_name ? `${a.file_name}${a.context ? ` · ${a.context}` : ''}` : detail }
}

export const wantsAlert = (prefs: Pick<PrefsRow, 'work_alerts'>, type: ActivityType) => prefs.work_alerts?.[type] !== false
