import { beforeEach, describe, expect, it } from 'vitest'

// minimal browser globals so the store can run under node
const mem = new Map<string, string>()
;(globalThis as unknown as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
}
;(globalThis as unknown as Record<string, unknown>).window = { addEventListener() {}, removeEventListener() {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })

const { createStore } = await import('./store')

const user = { id: 'u1', email: null, name: 'T' }
const soon = () => new Date(Date.now() + 3600_000 * 5).toISOString()

describe('store', () => {
  beforeEach(() => mem.clear())

  it('assigns an id even when the form passes id: undefined, and plans reminders', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ id: undefined, title: 'Dentist', kind: 'appointment', starts_at: soon() })
    expect(ev.id).toBeTruthy()
    expect(s.getState().events).toHaveLength(1)
    expect(s.getState().reminders).toHaveLength(1)
    expect(s.getState().reminders[0].offset_min).toBe(60)
  })

  it('persists across reloads and isolates users', () => {
    const a = createStore(user, null)
    a.actions.saveEvent({ title: 'Mine', kind: 'reminder', starts_at: soon() })
    expect(createStore(user, null).getState().events).toHaveLength(1)
    expect(createStore({ ...user, id: 'u2' }, null).getState().events).toHaveLength(0)
  })

  it('editing a time moves the same reminder; completing cancels; deleting cascades', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ title: 'Call', kind: 'meeting', starts_at: soon() })
    const rid = s.getState().reminders[0].id
    s.actions.saveEvent({ id: ev.id, title: 'Call', kind: 'meeting', starts_at: new Date(Date.now() + 3600_000 * 8).toISOString() })
    expect(s.getState().reminders).toHaveLength(1)
    expect(s.getState().reminders[0].id).toBe(rid)
    s.actions.setComplete(ev.id, true)
    expect(s.getState().reminders).toHaveLength(0)
    s.actions.setComplete(ev.id, false)
    expect(s.getState().reminders).toHaveLength(1)
    s.actions.deleteEvent(ev.id)
    expect(s.getState().events).toHaveLength(0)
    expect(s.getState().reminders).toHaveLength(0)
  })

  it('delivers a due reminder once, snooze and dismiss work', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ title: 'Now', kind: 'reminder', starts_at: new Date(Date.now() + 1000).toISOString() })
    s.actions.tick(new Date(Date.now() + 5000))
    s.actions.tick(new Date(Date.now() + 6000))
    expect(s.getState().notifications).toHaveLength(1)
    const n = s.getState().notifications[0]
    expect(n.event_id).toBe(ev.id)
    s.actions.setNotification(n.id, 'snoozed', new Date(Date.now() + 600_000).toISOString())
    s.actions.tick(new Date(Date.now() + 5000))
    expect(s.getState().notifications[0].status).toBe('snoozed')
    s.actions.tick(new Date(Date.now() + 700_000))
    expect(s.getState().notifications[0].status).toBe('active')
    s.actions.setNotification(n.id, 'dismissed')
    expect(s.getState().notifications[0].status).toBe('dismissed')
  })

  it('changing a default reminder updates upcoming reminders', () => {
    const s = createStore(user, null)
    s.actions.saveEvent({ title: 'Mtg', kind: 'meeting', starts_at: soon() })
    s.actions.savePrefs({ defaults: { ...s.getState().prefs.defaults, meeting: [30] } })
    expect(s.getState().reminders.map((r) => r.offset_min)).toEqual([30])
  })

  it('queues writes for the server and keeps them until they succeed', async () => {
    const calls: string[] = []
    let fail = true
    const remote = {
      list: async () => [],
      put: async (t: string) => {
        if (fail) throw new Error('offline')
        calls.push(t)
      },
      del: async () => {},
    }
    const s = createStore(user, remote as never)
    s.actions.saveEvent({ title: 'Q', kind: 'reminder', starts_at: soon() })
    await new Promise((r) => setTimeout(r, 20))
    expect(s.getState().pending).toBeGreaterThan(0)
    expect(s.getState().events).toHaveLength(1) // optimistic, still visible
    fail = false
    await s.actions.flush()
    expect(s.getState().pending).toBe(0)
    expect(calls).toContain('events')
  })

  it('completing a repeating item moves it to the next occurrence and keeps its reminder', () => {
    const s = createStore(user, null)
    const start = new Date(Date.now() + 3600_000).toISOString()
    const ev = s.actions.saveEvent({ title: 'Vitamins', kind: 'reminder', starts_at: start, recurrence: 'daily' })
    s.actions.setComplete(ev.id, true)
    const after = s.getState().events[0]
    expect(after.completed_at).toBeNull()
    expect(new Date(after.starts_at).getTime()).toBeGreaterThan(new Date(start).getTime())
    expect(s.getState().reminders).toHaveLength(1)
  })

  it('reschedule moves the end with the start, re-arms reminders, and never edits other apps', () => {
    const s = createStore(user, null)
    const t0 = Date.now() + 3600_000 * 2
    const ev = s.actions.saveEvent({ title: 'Dentist', kind: 'appointment', starts_at: new Date(t0).toISOString(), ends_at: new Date(t0 + 1800_000).toISOString() })
    const to = new Date(t0 + 3600_000 * 24).toISOString()
    expect(s.actions.reschedule(ev.id, to)).toBe(true)
    const moved = s.getState().events[0]
    expect(moved.starts_at).toBe(to)
    expect(new Date(moved.ends_at!).getTime() - new Date(moved.starts_at).getTime()).toBe(1800_000)
    expect(s.getState().reminders).toHaveLength(1)
    const ext = s.actions.saveEvent({ title: 'Team sync', kind: 'meeting', starts_at: soon(), provider: 'teams', source_id: 'x1' })
    expect(s.actions.reschedule(ext.id, to)).toBe(false)
  })

  it('pins, archives, adds a reminder offset, and previews Pro only on this device', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ title: 'Doctor', kind: 'appointment', starts_at: soon() })
    s.actions.setPinned(ev.id, true)
    expect(s.getState().events[0].pinned).toBe(true)
    s.actions.addReminderOffset(ev.id, 30)
    expect(s.getState().reminders.map((r) => r.offset_min).sort((a, b) => a - b)).toEqual([30, 60])
    expect(s.getState().plan).toBe('free')
    s.actions.setPlanPreview(true)
    expect(createStore(user, null).getState().plan).toBe('pro')
  })

  const DUE = new Date(Date.now() + 3 * 86400_000).toISOString()
  const OCC = new Date().toISOString()
  const incoming = (o: Record<string, unknown> = {}) => ({
    provider: 'google_classroom' as const, source_id: 'cw1', source_url: 'https://classroom.google.com/x', type: 'assignment' as const,
    title: 'Essay', context: 'English', due_at: DUE, occurred_at: OCC, ...o,
  })

  it('ingests activity once, alerts once, and respects per-type alert settings', () => {
    const s = createStore(user, null)
    expect(s.actions.ingestActivities([incoming()])).toEqual({ stored: 1, alerts: 1 })
    expect(s.actions.ingestActivities([incoming()])).toEqual({ stored: 0, alerts: 0 })
    expect(s.getState().activities).toHaveLength(1)
    expect(s.getState().notifications[0].activity_id).toBe(s.getState().activities[0].id)
    s.actions.savePrefs({ work_alerts: { ...s.getState().prefs.work_alerts, file: false } })
    expect(s.actions.ingestActivities([incoming({ source_id: 'f1', type: 'file', title: 'Notes.pdf', due_at: null, file_name: 'Notes.pdf', file_url: 'https://x/f' })])).toEqual({ stored: 1, alerts: 0 })
  })

  it('reading settles the alert; opening does not complete; adding to schedule is idempotent', () => {
    const s = createStore(user, null)
    s.actions.ingestActivities([incoming()])
    const a = s.getState().activities[0]
    s.actions.setActivityRead(a.id, true)
    expect(s.getState().notifications[0].status).toBe('dismissed')
    expect(s.getState().activities[0].status).toBe('new')
    s.actions.addActivityToSchedule(a.id)
    s.actions.addActivityToSchedule(a.id)
    const evs = s.getState().events
    expect(evs).toHaveLength(1)
    expect(evs[0]).toMatchObject({ provider: 'google_classroom', kind: 'deadline', source_url: 'https://classroom.google.com/x' })
    expect(s.getState().reminders.length).toBeGreaterThan(0)
  })

  it('a failed sync is shown as failed, never as connected', () => {
    const s = createStore(user, null)
    s.actions.reportSync('teams', { ok: true })
    expect(s.getState().integrations[0]).toMatchObject({ status: 'connected', error: null })
    s.actions.reportSync('teams', { ok: false, error: 'Sign-in expired', authExpired: true })
    expect(s.getState().integrations[0]).toMatchObject({ status: 'permission_expired', error: 'Sign-in expired' })
  })

  it('keeps a finished record when a repeating item advances, and logs history once', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ title: 'Vitamins', kind: 'task', starts_at: new Date(Date.now() + 3600_000).toISOString(), recurrence: 'daily' })
    s.actions.setComplete(ev.id, true)
    const st = s.getState()
    expect(st.events).toHaveLength(2)
    expect(st.events.filter((e) => e.completed_at && !e.recurrence)).toHaveLength(1)
    expect(st.reminders).toHaveLength(1)
    expect(st.history.filter((h) => h.type === 'created')).toHaveLength(1)
    expect(st.history.filter((h) => h.type === 'completed')).toHaveLength(1)
  })

  it('cancelling removes reminders and keeps the item; attendance edits never duplicate', () => {
    const s = createStore(user, null)
    const ev = s.actions.saveEvent({ title: 'Quiz', kind: 'task', starts_at: soon() })
    s.actions.setCancelled(ev.id, true)
    expect(s.getState().events[0].cancelled_at).toBeTruthy()
    expect(s.getState().reminders).toHaveLength(0)
    const a = s.actions.saveAttendance({ title: 'Math', occurred_at: soon(), status: 'present', kind: 'class' })
    s.actions.saveAttendance({ ...a, status: 'absent' })
    expect(s.getState().attendance).toHaveLength(1)
    expect(s.getState().attendance[0].status).toBe('absent')
  })

  it('creates the default categories once', () => {
    const s = createStore(user, null)
    s.actions.ensureCategories()
    s.actions.ensureCategories()
    expect(s.getState().categories.map((c) => c.name)).toEqual(['School', 'Work', 'Personal'])
  })
})
