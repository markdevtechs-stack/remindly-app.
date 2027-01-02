import { describe, expect, it } from 'vitest'
import type { EventRow } from '../types'
import { dedupeEvents } from './dedupe'
import { advanceEvent, nextOccurrence } from './recurrence'
import { findConflicts } from './conflicts'
import { buildOverview } from './overview'
import { searchAll } from './search'
import { ask } from './assistant'
import { parseQuick } from './parser'

const TZ = 'Asia/Manila'
const NOW = new Date('2026-12-22T00:00:00Z') // 08:00 Tue in Manila
let n = 0
const mk = (o: Partial<EventRow>): EventRow => ({
  id: `e${++n}`, user_id: 'u', provider: 'personal', source_id: null, source_url: null, kind: 'meeting', title: 'Item',
  description: null, location: null, meeting_link: null, notes: null, starts_at: '2026-12-22T02:00:00Z', ends_at: null,
  all_day: false, important: false, pinned: false, recurrence: null, reminder_offsets: null, completed_at: null,
  deleted_at: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...o,
})
const uni = (es: EventRow[]) => dedupeEvents(es)

describe('recurrence', () => {
  it('keeps the local clock time', () => {
    expect(nextOccurrence('2026-12-22T01:00:00Z', 'daily', TZ)).toBe('2026-12-23T01:00:00.000Z')
    expect(nextOccurrence('2026-12-22T01:00:00Z', 'weekly', TZ)).toBe('2026-12-29T01:00:00.000Z')
  })
  it('skips weekends for weekdays', () => {
    // Fri 25 Dec 2026 09:00 Manila -> Mon 28 Dec
    expect(nextOccurrence('2026-12-25T01:00:00Z', 'weekdays', TZ)).toBe('2026-12-28T01:00:00.000Z')
  })
  it('clamps monthly to the last day', () => {
    expect(nextOccurrence('2026-01-31T01:00:00Z', 'monthly', TZ)).toBe('2026-02-28T01:00:00.000Z')
  })
  it('advances past now and keeps the duration', () => {
    const r = advanceEvent({ starts_at: '2026-12-10T01:00:00Z', ends_at: '2026-12-10T02:00:00Z', recurrence: 'daily' }, NOW, TZ)
    expect(r.starts_at).toBe('2026-12-22T01:00:00.000Z')
    expect(r.ends_at).toBe('2026-12-22T02:00:00.000Z')
  })
})

describe('parser recurrence', () => {
  it('reads repeats', () => {
    expect(parseQuick('take vitamins every day at 8am', NOW, TZ).recurrence).toBe('daily')
    expect(parseQuick('standup every weekday at 9am', NOW, TZ).recurrence).toBe('weekdays')
    const w = parseQuick('gym every monday at 6pm', NOW, TZ)
    expect(w.recurrence).toBe('weekly')
    expect(w.dateKey).toBe('2026-12-28')
    expect(w.title).toBe('Gym')
    expect(parseQuick('call mom tomorrow', NOW, TZ).recurrence).toBeNull()
  })
})

describe('conflicts', () => {
  it('finds overlap, suggests free slots, and only lets Remindly items move', () => {
    const a = mk({ title: 'Team sync', provider: 'teams', source_id: 'x', starts_at: '2026-12-22T02:00:00Z', ends_at: '2026-12-22T03:00:00Z' })
    const b = mk({ title: 'Dentist', kind: 'appointment', starts_at: '2026-12-22T02:30:00Z', ends_at: '2026-12-22T03:30:00Z' })
    const c = findConflicts(uni([a, b]), NOW, TZ)
    expect(c).toHaveLength(1)
    expect(c[0].overlapMin).toBe(30)
    expect(c[0].movable?.title).toBe('Dentist')
    expect(c[0].suggestions.length).toBeGreaterThan(0)
    expect(c[0].suggestions).not.toContain('2026-12-22T02:30:00.000Z')
  })
  it('does not treat two external events as movable', () => {
    const a = mk({ provider: 'teams', source_id: '1', starts_at: '2026-12-22T02:00:00Z', ends_at: '2026-12-22T03:00:00Z' })
    const b = mk({ provider: 'outlook', source_id: '2', title: 'Other', starts_at: '2026-12-22T02:30:00Z', ends_at: '2026-12-22T03:30:00Z' })
    const c = findConflicts(uni([a, b]), NOW, TZ)
    expect(c[0].movable).toBeNull()
    expect(c[0].suggestions).toEqual([])
  })
  it('ignores back-to-back items, deadlines and finished events', () => {
    const a = mk({ starts_at: '2026-12-22T02:00:00Z', ends_at: '2026-12-22T03:00:00Z' })
    const b = mk({ title: 'B', starts_at: '2026-12-22T03:00:00Z', ends_at: '2026-12-22T04:00:00Z' })
    const d = mk({ kind: 'deadline', title: 'D', starts_at: '2026-12-22T02:30:00Z' })
    expect(findConflicts(uni([a, b, d]), NOW, TZ)).toHaveLength(0)
  })
})

describe('overview', () => {
  it('puts overdue first and does not repeat the next item', () => {
    const od = mk({ kind: 'task', title: 'Old task', starts_at: '2026-12-21T01:00:00Z' })
    const next = mk({ title: 'Standup', starts_at: '2026-12-22T01:00:00Z' })
    const dl = mk({ kind: 'deadline', title: 'Report', starts_at: '2026-12-23T01:00:00Z' })
    const o = buildOverview(uni([od, next, dl]), NOW, TZ)
    expect(o.next?.title).toBe('Standup')
    expect(o.attention.map((a) => a.reason)).toEqual(['Overdue', 'Due soon'])
  })
})

describe('search', () => {
  it('matches every word, across kinds, and filters', () => {
    const es = [mk({ title: 'Budget review', kind: 'meeting' }), mk({ title: 'Budget report', kind: 'deadline' }), mk({ title: 'Gym' })]
    expect(searchAll(es, [], 'budget', NOW)).toHaveLength(2)
    expect(searchAll(es, [], 'budget report', NOW)).toHaveLength(1)
    expect(searchAll(es, [], 'budget', NOW, { kind: 'deadline' })).toHaveLength(1)
    expect(searchAll(es, [], '   ', NOW)).toHaveLength(0)
  })
})

describe('assistant', () => {
  const es = uni([
    mk({ title: 'Doctor', kind: 'appointment', starts_at: '2026-12-23T02:00:00Z' }),
    mk({ title: 'Report', kind: 'deadline', starts_at: '2026-12-30T02:00:00Z' }),
    mk({ title: 'Old', kind: 'task', starts_at: '2026-12-20T02:00:00Z' }),
  ])
  it('answers from real data only', () => {
    expect(ask('What do I have tomorrow?', es, NOW, TZ).items.map((e) => e.title)).toEqual(['Doctor'])
    expect(ask('what tasks are overdue?', es, NOW, TZ).items.map((e) => e.title)).toEqual(['Old'])
    expect(ask('show my upcoming deadlines', es, NOW, TZ).items.map((e) => e.title)).toEqual(['Report'])
    expect(ask('what do I have on friday', [], NOW, TZ).text).toMatch(/Nothing is scheduled/)
  })
  it('proposes, never applies, a reminder change', () => {
    const a = ask('Remind me 30 minutes before my appointment', es, NOW, TZ)
    expect(a.proposal).toMatchObject({ kind: 'add_reminder_offset', offset: 30 })
    expect(ask('remind me 30 minutes before my wedding', es, NOW, TZ).proposal).toBeUndefined()
  })
  it('admits what it cannot do', () => {
    expect(ask('write me a poem', es, NOW, TZ).text).toMatch(/I can answer/)
    expect(ask('do I have conflicts', es, NOW, TZ).text).toMatch(/Pro/)
    expect(ask('do I have conflicts', es, NOW, TZ, true).text).toMatch(/No overlapping/)
    expect(ask('brief me', es, NOW, TZ, true).text).toMatch(/today/)
  })
})

describe('missed alerts', () => {
  it('fire after the time only if the item is not done and not long stale', async () => {
    const { planReminders, runTick, reminderBody } = await import('./reminders')
    const { DEFAULT_REMINDERS } = await import('../types')
    const prefs = { defaults: DEFAULT_REMINDERS, timezone: 'UTC', quiet_enabled: false, quiet_start: '22:00', quiet_end: '07:00' } as never
    const ev = { id: 'e1', user_id: 'u', title: 'Call mom', kind: 'reminder', starts_at: '2030-01-01T10:00:00.000Z', ends_at: null, reminder_offsets: [0, -10], important: false, completed_at: null, deleted_at: null, provider: 'personal' } as never
    const plan = planReminders(ev, [], prefs, new Date('2030-01-01T09:00:00Z'))
    expect(plan.upserts.map((r) => r.offset_min).sort((a, b) => a - b)).toEqual([-10, 0])
    expect(plan.upserts.find((r) => r.offset_min === -10)!.fire_at).toBe('2030-01-01T10:10:00.000Z')
    const fired = (e: unknown, iso: string) => runTick([e as never], plan.upserts, [], prefs, new Date(iso)).newNotifications.length
    expect(fired(ev, '2030-01-01T10:11:00Z')).toBe(1) // the at-time alert is stale by now; only the missed one speaks
    expect(fired(ev, '2030-01-01T14:00:00Z')).toBe(0)
    expect(fired({ ...(ev as object), completed_at: '2030-01-01T10:02:00Z' }, '2030-01-01T10:11:00Z')).toBe(0)
    expect(reminderBody(ev, -10, 'UTC')).toMatch(/missed/i)
  })
})
