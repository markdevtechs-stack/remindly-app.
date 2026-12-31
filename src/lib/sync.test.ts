import { describe, expect, it } from 'vitest'
import { mergeActivities } from './sync'
import type { IncomingActivity } from './sync'
import type { ActivityRow } from '../types'

const NOW = new Date('2026-12-22T00:00:00Z')
let n = 0
const id = () => `a${++n}`
const inc = (o: Partial<IncomingActivity> = {}): IncomingActivity => ({
  provider: 'google_classroom', source_id: 'cw1', source_url: 'https://classroom.google.com/c/1/a/1', type: 'assignment',
  title: 'Essay draft', context: 'English 10', due_at: '2026-12-30T10:00:00Z', occurred_at: '2026-12-21T09:00:00Z', ...o,
})
const run = (existing: ActivityRow[], batch: IncomingActivity[]) => mergeActivities(existing, batch, 'u', NOW, id)

describe('mergeActivities', () => {
  it('stores a new item once and raises one notice', () => {
    const r = run([], [inc()])
    expect(r.upserts).toHaveLength(1)
    expect(r.upserts[0]).toMatchObject({ status: 'new', change: 'new', read_at: null, saved: false })
    expect(r.notices[0].title).toBe('New assignment in Google Classroom')
    expect(r.notices[0].body).toBe('Essay draft · English 10')
  })

  it('is idempotent: syncing the same data again writes and notifies nothing', () => {
    const first = run([], [inc()])
    const again = run(first.upserts, [inc()])
    expect(again.upserts).toHaveLength(0)
    expect(again.notices).toHaveLength(0)
  })

  it('collapses repeats inside one batch', () => {
    expect(run([], [inc(), inc({ title: 'Essay draft v2' })]).upserts).toHaveLength(1)
  })

  it('a changed deadline resurfaces the item as unread, notifies once, keeps the user state', () => {
    const [row] = run([], [inc()]).upserts
    const mine: ActivityRow = { ...row, read_at: '2026-12-21T10:00:00Z', saved: true, status: 'in_progress', archived_at: '2026-12-21T11:00:00Z' }
    const r = run([mine], [inc({ due_at: '2026-12-28T10:00:00Z' })])
    expect(r.upserts[0]).toMatchObject({ change: 'rescheduled', read_at: null, archived_at: null, saved: true, status: 'in_progress' })
    expect(r.notices.map((x) => x.title)).toEqual(['Deadline changed in Google Classroom'])
    expect(run(r.upserts, [inc({ due_at: '2026-12-28T10:00:00Z' })]).notices).toHaveLength(0)
  })

  it('edited instructions and new files are updates', () => {
    const [row] = run([], [inc({ description: 'one page' })]).upserts
    expect(run([row], [inc({ description: 'two pages' })]).notices[0].title).toBe('Assignment updated in Google Classroom')
  })

  it('cancellations notify once and never for unseen items', () => {
    const [row] = run([], [inc({ type: 'meeting', provider: 'teams', source_id: 'm1', due_at: null })]).upserts
    const c = run([row], [inc({ type: 'meeting', provider: 'teams', source_id: 'm1', due_at: null, cancelled: true })])
    expect(c.notices[0].title).toBe('Meeting cancelled in Microsoft Teams')
    expect(run(c.upserts, [inc({ type: 'meeting', provider: 'teams', source_id: 'm1', due_at: null, cancelled: true })]).notices).toHaveLength(0)
    expect(run([], [inc({ cancelled: true })]).upserts).toHaveLength(0)
  })

  it('the provider can complete an item, and opening one never does', () => {
    const [row] = run([], [inc()]).upserts
    expect(run([row], [inc({ status: 'completed' })]).upserts[0].status).toBe('completed')
    expect(run([{ ...row, read_at: NOW.toISOString() }], [inc()]).upserts).toHaveLength(0)
  })

  it('same source id under different providers stays separate', () => {
    expect(run([], [inc(), inc({ provider: 'teams' })]).upserts).toHaveLength(2)
  })
})
