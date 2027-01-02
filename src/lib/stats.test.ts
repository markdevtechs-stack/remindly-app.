import { describe, expect, it } from 'vitest'
import type { ActivityRow, AttendanceRow, CategoryRow, EventRow, HistoryRow } from '../types'
import { attendanceStats, buildItems, buckets, monthDays, prevStartKey, rangeFor, recap, taskStats } from './stats'

const TZ = 'Asia/Manila'
const day = (d: string, t = '12:00') => new Date(`${d}T${t}:00+08:00`).toISOString() // a Manila wall-clock time

let n = 0
const ev = (p: Partial<EventRow>): EventRow =>
  ({ id: `e${++n}`, user_id: 'u', provider: 'personal', source_id: null, source_url: null, kind: 'task', title: 't', description: null, location: null, meeting_link: null, notes: null, starts_at: day('2027-01-05'), ends_at: null, all_day: false, important: false, pinned: false, recurrence: null, reminder_offsets: null, completed_at: null, deleted_at: null, created_at: day('2027-01-04'), updated_at: day('2027-01-04'), ...p }) as EventRow
const att = (status: AttendanceRow['status'], p: Partial<AttendanceRow> = {}): AttendanceRow =>
  ({ id: `a${++n}`, user_id: 'u', category_id: null, kind: 'class', title: 'Math', description: null, occurred_at: day('2027-01-05'), status, event_id: null, created_at: day('2027-01-05'), updated_at: day('2027-01-05'), ...p })
const cats: CategoryRow[] = [{ id: 'school', user_id: 'u', name: 'School', color: '#000', providers: ['google_classroom'], archived_at: null, created_at: '', updated_at: '' }]
const act = (p: Partial<ActivityRow>): ActivityRow =>
  ({ id: `x${++n}`, user_id: 'u', provider: 'google_classroom', source_id: `s${n}`, source_url: null, type: 'assignment', title: 'Essay', description: null, context: null, due_at: day('2027-01-06'), occurred_at: day('2027-01-04'), priority: 'normal', status: 'not_started', file_name: null, file_url: null, change: 'new', read_at: null, saved: false, archived_at: null, created_at: day('2027-01-04'), updated_at: day('2027-01-04'), ...p }) as ActivityRow

const NOW = new Date(day('2027-01-08')).getTime() // a Friday

describe('periods', () => {
  it('weeks start on Monday and months and years line up with the calendar in the user timezone', () => {
    const w = rangeFor('week', '2027-01-06', TZ) // Wednesday
    expect(w.startKey).toBe('2027-01-04')
    expect(w.end - w.start).toBe(7 * 86400000)
    expect(rangeFor('month', '2027-02-14', TZ).label).toBe('February 2027')
    expect(rangeFor('year', '2027-06-01', TZ).end - rangeFor('year', '2027-06-01', TZ).start).toBe(365 * 86400000)
    expect(prevStartKey('month', '2027-01-01')).toBe('2026-12-01')
  })
})

describe('attendance', () => {
  it('percentage uses Present and Absent only; Not counted is excluded', () => {
    const r = rangeFor('week', '2027-01-05', TZ)
    const s = attendanceStats([att('present'), att('present'), att('present'), att('absent'), att('not_counted'), att('not_counted')], r, 'all')
    expect(s).toMatchObject({ present: 3, absent: 1, notCounted: 2, total: 6, pct: 75 })
  })
  it('is null (not 0) when nothing can be measured, and can be changed to a new status', () => {
    const r = rangeFor('week', '2027-01-05', TZ)
    expect(attendanceStats([att('not_counted')], r, 'all').pct).toBeNull()
    expect(attendanceStats([{ ...att('absent'), status: 'present' }], r, 'all').pct).toBe(100)
  })
  it('keeps categories apart and counts meetings attended', () => {
    const r = rangeFor('week', '2027-01-05', TZ)
    const rows = [att('present', { category_id: 'school' }), att('absent', { category_id: 'work' }), att('present', { kind: 'meeting', category_id: 'work' })]
    expect(attendanceStats(rows, r, 'school').pct).toBe(100)
    expect(attendanceStats(rows, r, 'work')).toMatchObject({ pct: 50, meetingsAttended: 1 })
  })
})

describe('tasks', () => {
  const range = rangeFor('week', '2027-01-05', TZ)
  it('counts received, completed, remaining and overdue, and the rate of what was due', () => {
    const items = buildItems(
      [
        ev({ completed_at: day('2027-01-05') }),
        ev({ starts_at: day('2027-01-06') }), // due Wed, not done by Fri: overdue
        ev({ starts_at: day('2027-01-08', '20:00') }), // due Fri evening: still ahead
        ev({ completed_at: day('2027-01-07'), starts_at: day('2027-01-07') }),
      ],
      [],
      cats,
      [],
    )
    const t = taskStats(items, range, NOW)
    expect(t).toMatchObject({ received: 4, completed: 2, remaining: 2, overdue: 1, planned: 4, plannedDone: 2, rate: 50 })
  })
  it('cancelled tasks never hurt the rate and are counted on their own', () => {
    const items = buildItems([ev({ completed_at: day('2027-01-05') }), ev({ cancelled_at: day('2027-01-06') })], [], cats, [])
    const t = taskStats(items, range, NOW)
    expect(t).toMatchObject({ cancelled: 1, planned: 1, rate: 100, remaining: 0, overdue: 0 })
  })
  it('meetings are tracked by attendance, not as tasks, and deleted items vanish', () => {
    const items = buildItems([ev({ kind: 'meeting' }), ev({ deleted_at: day('2027-01-06') }), ev({})], [], cats, [])
    expect(items).toHaveLength(1)
  })
  it('an assignment is counted once even if it was also put on the schedule', () => {
    const a = act({})
    const onSchedule = ev({ kind: 'deadline', provider: 'google_classroom', source_id: `activity:${a.source_id}`, title: a.title })
    const items = buildItems([onSchedule], [a], cats, [])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ source: 'app', categoryId: 'school' })
  })
  it('an app assignment finished by the user is a submission, dated from the log not from later edits', () => {
    const a = act({ status: 'completed', updated_at: day('2027-02-20') }) // touched much later (read, saved)
    const log: HistoryRow[] = [{ id: 'h', user_id: 'u', at: day('2027-01-06'), type: 'completed', subject_id: a.id, title: a.title, category_id: null, detail: null }]
    const t = taskStats(buildItems([], [a], cats, log), range, NOW)
    expect(t).toMatchObject({ submitted: 1, completed: 1 })
  })
  it('editing a task keeps its history: the period it was received in does not move', () => {
    const e = ev({ created_at: day('2027-01-04'), updated_at: day('2027-03-01') })
    const lastWeek = rangeFor('week', '2026-12-30', TZ)
    expect(taskStats(buildItems([e], [], cats, []), lastWeek, NOW).received).toBe(0)
    expect(taskStats(buildItems([e], [], cats, []), range, NOW).received).toBe(1)
  })
})

describe('recap', () => {
  it('compares with the previous period and builds one bar per day', () => {
    const items = buildItems([ev({ completed_at: day('2027-01-05'), created_at: day('2027-01-04') }), ev({ completed_at: day('2026-12-30'), created_at: day('2026-12-29'), starts_at: day('2026-12-30') })], [], cats, [])
    const r = recap({ items, attendance: [att('present')], period: 'week', anchorKey: '2027-01-05', tz: TZ, cat: 'all', asOf: NOW })
    expect(r.tasks.completed).toBe(1)
    expect(r.prevTasks.completed).toBe(1)
    expect(r.attendance.pct).toBe(100)
    expect(r.buckets).toHaveLength(7)
    expect(r.buckets.reduce((s, b) => s + b.completed, 0)).toBe(1)
    expect(buckets(items, 'year', rangeFor('year', '2027-05-01', TZ), TZ)).toHaveLength(12)
  })
})

describe('calendar', () => {
  const month = '2027-01-01'
  const days = (evs: EventRow[]) => monthDays(buildItems(evs, [], cats, []), month, TZ, NOW)
  it('green when everything was done on time, yellow for a mix, red when most was late or missed', () => {
    const d = days([
      ev({ starts_at: day('2027-01-04'), completed_at: day('2027-01-04') }),
      ev({ starts_at: day('2027-01-05'), completed_at: day('2027-01-05') }), ev({ starts_at: day('2027-01-05') }),
      ev({ starts_at: day('2027-01-06'), completed_at: day('2027-01-07') }), ev({ starts_at: day('2027-01-06') }),
    ])
    expect(d.get('2027-01-04')?.state).toBe('green')
    expect(d.get('2027-01-05')?.state).toBe('yellow') // one done, one missed: exactly half is not "mostly"
    expect(d.get('2027-01-06')?.state).toBe('red') // one late, one missed
  })
  it('today and later days with nothing finished stay grey, and cancelled items never count', () => {
    const d = days([ev({ starts_at: day('2027-01-08', '20:00') }), ev({ starts_at: day('2027-01-20') }), ev({ starts_at: day('2027-01-04'), cancelled_at: day('2027-01-04') })])
    expect(d.get('2027-01-08')?.state).toBe('pending')
    expect(d.get('2027-01-20')?.state).toBe('pending')
    expect(d.has('2027-01-04')).toBe(false)
  })
})
