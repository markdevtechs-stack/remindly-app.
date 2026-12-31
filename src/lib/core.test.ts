import { describe, expect, it } from 'vitest'
import { parseQuick } from './parser'
import { applyQuietHours, planReminders, runTick, offsetsFor } from './reminders'
import { dedupeEvents } from './dedupe'
import { addDays, dayKey, timeOfDay, zonedToUtc } from './time'
import { DEFAULT_REMINDERS, DEFAULT_WORK_ALERTS } from '../types'
import type { EventRow, PrefsRow, ReminderRow } from '../types'

const TZ = 'Asia/Manila'
// Mon 2026-12-21 22:51 Manila
const NOW = new Date('2026-12-21T14:51:00Z')

const prefs: PrefsRow = {
  id: 'u', user_id: 'u', timezone: TZ, theme: 'light',
  quiet_enabled: false, quiet_start: '22:00', quiet_end: '07:00',
  defaults: DEFAULT_REMINDERS, work_alerts: DEFAULT_WORK_ALERTS, updated_at: NOW.toISOString(),
}

const mkEvent = (o: Partial<EventRow> = {}): EventRow => ({
  id: 'e1', user_id: 'u', provider: 'personal', source_id: null, source_url: null,
  kind: 'meeting', title: 'Project discussion', description: null, location: null,
  meeting_link: null, notes: null, starts_at: '2026-12-22T01:00:00Z', ends_at: null,
  all_day: false, important: false, pinned: false, recurrence: null, reminder_offsets: null, completed_at: null,
  deleted_at: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...o,
})

describe('time', () => {
  it('converts wall-clock time in a zone to UTC and back', () => {
    const d = zonedToUtc('2026-12-22', '09:00', TZ)
    expect(d.toISOString()).toBe('2026-12-22T01:00:00.000Z')
    expect(timeOfDay(d, TZ)).toBe('09:00')
    expect(dayKey(NOW, TZ)).toBe('2026-12-21')
  })
  it('handles DST zones', () => {
    expect(zonedToUtc('2026-07-01', '09:00', 'America/New_York').toISOString()).toBe('2026-07-01T13:00:00.000Z')
    expect(zonedToUtc('2026-12-01', '09:00', 'America/New_York').toISOString()).toBe('2026-12-01T14:00:00.000Z')
  })
  it('adds days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('quick-add parser', () => {
  it('"Remind me to buy groceries at 6 PM."', () => {
    const p = parseQuick('Remind me to buy groceries at 6 PM.', NOW, TZ)
    expect(p.title).toBe('Buy groceries')
    expect(p.kind).toBe('reminder')
    expect(p.time).toBe('18:00')
    expect(p.dateKey).toBe('2026-12-22') // 6 PM already passed tonight
    expect(p.ambiguousTime).toBe(false)
  })
  it('"Doctor appointment on Friday at 2 PM."', () => {
    const p = parseQuick('Doctor appointment on Friday at 2 PM.', NOW, TZ)
    expect(p.title).toBe('Doctor appointment')
    expect(p.kind).toBe('appointment')
    expect(p.dateKey).toBe('2026-12-25')
    expect(p.time).toBe('14:00')
  })
  it('"Finish my project before Wednesday."', () => {
    const p = parseQuick('Finish my project before Wednesday.', NOW, TZ)
    expect(p.title).toBe('Finish my project')
    expect(p.kind).toBe('deadline')
    expect(p.dateKey).toBe('2026-12-23')
    expect(p.time).toBe('09:00')
    expect(p.timeDefaulted).toBe(true)
  })
  it('flags a bare hour as ambiguous', () => {
    const p = parseQuick('call mom tomorrow at 7', NOW, TZ)
    expect(p.ambiguousTime).toBe(true)
    expect(p.dateKey).toBe('2026-12-22')
  })
  it('submit my project tomorrow at 8 AM', () => {
    const p = parseQuick('Remind me to submit my project tomorrow at 8 AM', NOW, TZ)
    expect(p.title).toBe('Submit my project')
    expect(p.dateKey).toBe('2026-12-22')
    expect(p.time).toBe('08:00')
  })
  it('relative times', () => {
    const p = parseQuick('remind me to stretch in 30 minutes', NOW, TZ)
    expect(p.title).toBe('Stretch')
    expect(p.dateKey).toBe('2026-12-21')
    expect(p.time).toBe('23:21')
  })
  it('reports missing date and time', () => {
    const p = parseQuick('buy a gift', NOW, TZ)
    expect(p.ambiguousDate).toBe(true) // user must confirm the assumed date
    const q = parseQuick('Mom birthday', NOW, TZ)
    expect(q.dateKey).toBeNull()
    expect(q.time).toBeNull()
  })
})

describe('reminder planning', () => {
  it('uses kind defaults and skips past reminders', () => {
    expect(offsetsFor(mkEvent(), prefs)).toEqual([15])
    expect(offsetsFor(mkEvent({ important: true }), prefs)).toEqual([1440, 60])
    const plan = planReminders(mkEvent({ important: true, starts_at: '2026-12-21T16:00:00Z' }), [], prefs, NOW)
    // 1 day before is in the past, 1 hour before (15:00Z) is still ahead
    expect(plan.upserts.map((r) => r.offset_min)).toEqual([60])
  })
  it('re-times reminders when the event moves and cancels when completed', () => {
    const ev = mkEvent()
    const first = planReminders(ev, [], prefs, NOW).upserts
    expect(first).toHaveLength(1)
    const moved = { ...ev, starts_at: '2026-12-22T03:00:00Z' }
    const plan = planReminders(moved, first, prefs, NOW)
    expect(plan.upserts[0].id).toBe(first[0].id) // same reminder, no duplicate
    expect(plan.upserts[0].fire_at).toBe('2026-12-22T02:45:00.000Z')
    const done = planReminders({ ...ev, completed_at: NOW.toISOString() }, first, prefs, NOW)
    expect(done.removes).toEqual([first[0].id])
  })
  it('removes reminders for offsets the user dropped', () => {
    const ev = mkEvent({ reminder_offsets: [15, 60] })
    const rs = planReminders(ev, [], prefs, NOW).upserts
    expect(rs).toHaveLength(2)
    const plan = planReminders({ ...ev, reminder_offsets: [15] }, rs, prefs, NOW)
    expect(plan.removes).toHaveLength(1)
  })
})

describe('tick', () => {
  const ev = mkEvent({ starts_at: '2026-12-21T15:00:00Z' })
  const rem: ReminderRow = { id: 'r1', user_id: 'u', event_id: 'e1', offset_min: 15, fire_at: '2026-12-21T14:45:00Z', status: 'scheduled', created_at: '' }
  it('delivers a due reminder exactly once', () => {
    const t1 = runTick([ev], [rem], [], prefs, NOW)
    expect(t1.newNotifications).toHaveLength(1)
    expect(t1.newNotifications[0].body).toBe('Meeting starts in 15 minutes.')
    const t2 = runTick([ev], t1.reminderUpdates, t1.newNotifications, prefs, NOW)
    expect(t2.newNotifications).toHaveLength(0)
  })
  it('does not deliver for deleted or completed events', () => {
    expect(runTick([{ ...ev, deleted_at: NOW.toISOString() }], [rem], [], prefs, NOW).newNotifications).toHaveLength(0)
    expect(runTick([{ ...ev, completed_at: NOW.toISOString() }], [rem], [], prefs, NOW).newNotifications).toHaveLength(0)
  })
  it('wakes snoozed notifications', () => {
    const n = { id: 'n', user_id: 'u', event_id: 'e1', reminder_id: null, title: 'x', body: 'y', status: 'snoozed' as const, snoozed_until: '2026-12-21T14:50:00Z', created_at: '' }
    expect(runTick([ev], [], [n], prefs, NOW).notificationUpdates[0].status).toBe('active')
  })
  it('defers delivery during quiet hours', () => {
    const q = { ...prefs, quiet_enabled: true }
    // 14:51Z = 22:51 Manila, inside 22:00-07:00
    expect(runTick([ev], [rem], [], q, NOW).newNotifications).toHaveLength(0)
    const later = new Date('2026-12-21T23:00:00Z') // 07:00 next day Manila
    expect(runTick([{ ...ev, starts_at: '2026-12-21T23:30:00Z' }], [rem], [], q, later).newNotifications).toHaveLength(1)
  })
})

describe('quiet hours', () => {
  const q = { ...prefs, quiet_enabled: true }
  it('moves a night reminder to the morning', () => {
    expect(applyQuietHours('2026-12-21T16:30:00Z', q)).toBe('2026-12-21T23:00:00.000Z') // 00:30 -> 07:00 Manila
    expect(applyQuietHours('2026-12-21T14:51:00Z', q)).toBe('2026-12-21T23:00:00.000Z') // 22:51 -> 07:00 next day
  })
  it('leaves daytime reminders alone', () => {
    expect(applyQuietHours('2026-12-21T04:00:00Z', q)).toBe('2026-12-21T04:00:00Z')
    expect(applyQuietHours('2026-12-21T04:00:00Z', prefs)).toBe('2026-12-21T04:00:00Z')
  })
})

describe('duplicate detection', () => {
  it('collapses the same meeting from two providers and repeated source ids', () => {
    const a = mkEvent({ id: 'a', provider: 'teams', source_id: 'T1' })
    const b = mkEvent({ id: 'b', provider: 'outlook', source_id: 'O9' })
    const c = mkEvent({ id: 'c', provider: 'teams', source_id: 'T1', updated_at: '2027-01-01' })
    const other = mkEvent({ id: 'd', provider: 'google_calendar', source_id: 'G1', title: 'Dentist' })
    const out = dedupeEvents([a, b, c, other])
    expect(out).toHaveLength(2)
    const meeting = out.find((e) => e.title === 'Project discussion')!
    expect(meeting.provider).toBe('teams')
    expect(meeting.alsoIn).toEqual(['outlook'])
  })
  it('keeps distinct events from the same provider', () => {
    const a = mkEvent({ id: 'a', provider: 'outlook', source_id: '1' })
    const b = mkEvent({ id: 'b', provider: 'outlook', source_id: '2' })
    expect(dedupeEvents([a, b])).toHaveLength(2)
  })
})

describe('parser kinds', () => {
  it('treats "call mom" as a reminder, not an appointment', () => {
    expect(parseQuick('Call mom tomorrow at 9 AM', NOW, TZ).kind).toBe('reminder')
  })
})
