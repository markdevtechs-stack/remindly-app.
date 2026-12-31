import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, Archive, BellOff, Check, ChevronRight, Clock, ExternalLink, MoreHorizontal, Undo2, X } from 'lucide-react'
import { useActions, useApp, useConflicts, useNow, usePro, useTz, useUi, useUnified } from '../state/app'
import { Badge, Button, EmptyState, PageHeader, Segmented, Skeleton, cx } from '../components/ui'
import { WorkInbox } from '../components/WorkInbox'
import { ConflictList } from '../components/Conflicts'
import { ProNote } from '../components/ProNote'
import { fmtDateShort, fmtTime, offsetLabel, relativeFromNow } from '../lib/time'
import { isOverdue } from '../lib/select'
import type { NotificationRow } from '../types'

type Tab = 'important' | 'upcoming' | 'attention' | 'completed' | 'archived'
const TABS: { value: Tab; label: string }[] = [
  { value: 'important', label: 'Important' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
]

export default function InboxPage() {
  const now = useNow(15000)
  const tz = useTz()
  const actions = useActions()
  const { toast, openActions } = useUi()
  const pro = usePro()
  const hydrated = useApp((s) => s.hydrated)
  const allNotifs = useApp((s) => s.notifications)
  const activities = useApp((s) => s.activities)
  const notifs = useMemo(() => allNotifs.filter((n) => !n.activity_id), [allNotifs]) // work alerts live in the Work view
  const [mode, setMode] = useState<'work' | 'reminders'>(activities.length > 0 ? 'work' : 'reminders')
  const unreadWork = activities.filter((a) => !a.read_at && !a.archived_at).length
  const reminders = useApp((s) => s.reminders)
  const events = useUnified()
  const conflicts = useConflicts(now)
  const [tab, setTab] = useState<Tab>('upcoming')

  const evById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events])
  const live = notifs.filter((n) => n.status === 'active' || n.status === 'snoozed')
  const byTime = (a: NotificationRow, b: NotificationRow) => b.created_at.localeCompare(a.created_at)
  const isImportant = (n: NotificationRow) => {
    const e = evById.get(n.event_id ?? '')
    return !!e && (e.important || e.pinned)
  }

  const important = live.filter(isImportant).sort(byTime)
  const upcoming = live.filter((n) => !isImportant(n)).sort(byTime)
  const overdue = events.filter((e) => isOverdue(e, now))
  const completed = notifs.filter((n) => n.status === 'dismissed' || n.status === 'completed').sort(byTime)
  const archived = notifs.filter((n) => n.status === 'archived').sort(byTime)
  const attentionCount = overdue.length + conflicts.length
  const counts: Record<Tab, number> = { important: important.length, upcoming: upcoming.length, attention: attentionCount, completed: 0, archived: 0 }

  const scheduled = reminders
    .filter((r) => r.status === 'scheduled' && new Date(r.fire_at).getTime() > now.getTime())
    .sort((a, b) => a.fire_at.localeCompare(b.fire_at))
    .slice(0, 5)

  const snooze = (n: NotificationRow, mins: number) => {
    actions.setNotification(n.id, 'snoozed', new Date(Date.now() + mins * 60000).toISOString())
    toast(`Snoozed for ${mins >= 60 ? '1 hour' : `${mins} minutes`}`)
  }
  const archive = (n: NotificationRow) => {
    actions.setNotification(n.id, 'archived')
    toast('Archived')
  }

  const card = (n: NotificationRow, mode: 'live' | 'completed' | 'archived' = 'live') => {
    const ev = evById.get(n.event_id ?? '')
    const snoozed = n.status === 'snoozed'
    return (
      <div key={n.id} className="anim-fade rounded-card border border-line bg-surface p-3.5 shadow-card">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-muted text-ink">
            <AlarmClock size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">{n.title}</p>
            <p className="text-[13px] text-sub">{n.body}</p>
            <p className="mt-0.5 text-xs text-sub">
              {snoozed && n.snoozed_until ? `Snoozed · returns ${relativeFromNow(n.snoozed_until, now)}` : relativeFromNow(n.created_at, now) === 'now' ? 'Just now' : relativeFromNow(n.created_at, now)}
              {n.status === 'dismissed' && ' · Dismissed'}
              {n.status === 'completed' && ' · Completed'}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 pl-12">
          {mode === 'live' && (
            <>
              {ev && (
                <Link to={`/event/${ev.id}`}>
                  <Button size="sm" icon={ChevronRight}>
                    View details
                  </Button>
                </Link>
              )}
              {!snoozed && (
                <Button size="sm" icon={Clock} onClick={() => snooze(n, 10)}>
                  Snooze 10 min
                </Button>
              )}
              {!snoozed && ev && ev.ends_at === null && (
                <Button size="sm" onClick={() => snooze(n, 60)}>
                  1 hour
                </Button>
              )}
              {ev?.provider === 'personal' && !ev.completed_at && ev.kind !== 'meeting' && ev.kind !== 'appointment' && (
                <Button size="sm" icon={Check} onClick={() => actions.setComplete(ev.id, true)}>
                  Complete
                </Button>
              )}
              {ev && (
                <Button size="sm" icon={MoreHorizontal} onClick={() => openActions(ev.id)}>
                  {ev.provider === 'personal' ? 'Reschedule' : 'More'}
                </Button>
              )}
              {ev?.source_url && (
                <a href={ev.source_url} target="_blank" rel="noreferrer">
                  <Button size="sm" icon={ExternalLink}>
                    Open original
                  </Button>
                </a>
              )}
              <Button size="sm" variant="ghost" icon={Archive} onClick={() => archive(n)}>
                Archive
              </Button>
              <Button size="sm" variant="ghost" icon={X} onClick={() => actions.setNotification(n.id, 'dismissed')}>
                Dismiss
              </Button>
            </>
          )}
          {mode === 'completed' && (
            <Button size="sm" variant="ghost" icon={Archive} onClick={() => archive(n)}>
              Archive
            </Button>
          )}
          {mode === 'archived' && (
            <Button size="sm" icon={Undo2} onClick={() => actions.setNotification(n.id, 'dismissed')}>
              Restore
            </Button>
          )}
        </div>
      </div>
    )
  }

  const empty = (title: string, body: string) => (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <EmptyState icon={BellOff} title={title} body={body} />
    </div>
  )

  return (
    <div className="space-y-4 lg:max-w-3xl">
      <PageHeader
        title="Inbox"
        right={
          live.length > 1 ? (
            <Button variant="secondary" size="sm" className="h-11" onClick={() => live.forEach((n) => actions.setNotification(n.id, 'dismissed'))}>
              Clear all
            </Button>
          ) : undefined
        }
      />

      <Segmented
        className="lg:max-w-xs"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'work', label: `Work${unreadWork ? ` ${unreadWork}` : ''}` },
          { value: 'reminders', label: 'Reminders' },
        ]}
      />

      {mode === 'work' ? (
        <WorkInbox />
      ) : (
        <>
      <div role="tablist" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cx('tap shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium', tab === t.value ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink/70 hover:bg-muted')}
          >
            {t.label}
            {counts[t.value] > 0 && <span className={cx('ml-1.5', tab === t.value ? 'opacity-70' : 'text-sub')}>{counts[t.value]}</span>}
          </button>
        ))}
      </div>

      {!hydrated ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 !rounded-card" />
          ))}
        </div>
      ) : tab === 'upcoming' ? (
        <div className="space-y-5">
          {upcoming.length > 0 ? <div className="space-y-2.5">{upcoming.map((n) => card(n))}</div> : empty('No alerts right now', "Reminders appear here when they're due.")}
          {scheduled.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold">Scheduled next</h3>
              <div className="divide-y divide-line/60 rounded-card border border-line bg-surface shadow-card">
                {scheduled.map((r) => {
                  const ev = evById.get(r.event_id)
                  if (!ev) return null
                  return (
                    <Link key={r.id} to={`/event/${ev.id}`} className="tap flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-muted">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{ev.title}</p>
                        <p className="text-xs text-sub">{offsetLabel(r.offset_min)}</p>
                      </div>
                      <span className="shrink-0 text-xs text-sub">
                        {fmtDateShort(r.fire_at, tz)}, {fmtTime(r.fire_at, tz)}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      ) : tab === 'important' ? (
        important.length ? <div className="space-y-2.5">{important.map((n) => card(n))}</div> : empty('Nothing important', 'Alerts for items you mark as important or pin show up here.')
      ) : tab === 'attention' ? (
        <div className="space-y-4">
          {overdue.length === 0 && conflicts.length === 0 && empty('All clear', "Nothing is overdue and nothing overlaps.")}
          {overdue.length > 0 && (
            <div className="space-y-2.5">
              {overdue.map((e) => (
                <div key={e.id} className="rounded-card border border-line bg-surface p-3.5 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{e.title}</p>
                      <p className="text-[13px] text-sub">
                        Was due {fmtDateShort(e.starts_at, tz)}, {fmtTime(e.starts_at, tz)}
                      </p>
                    </div>
                    <Badge tone="error">Overdue</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" icon={Check} onClick={() => actions.setComplete(e.id, true)}>
                      Complete
                    </Button>
                    <Button size="sm" icon={MoreHorizontal} onClick={() => openActions(e.id)}>
                      Reschedule
                    </Button>
                    <Link to={`/event/${e.id}`}>
                      <Button size="sm">View details</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
          {conflicts.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-semibold">Schedule conflicts</h3>
              <ConflictList conflicts={conflicts} />
            </section>
          )}
          {!pro && <ProNote feature="Schedule conflict detection" />}
        </div>
      ) : tab === 'completed' ? (
        completed.length ? <div className="space-y-2.5">{completed.slice(0, 50).map((n) => card(n, 'completed'))}</div> : empty('Nothing completed yet', 'Completed and dismissed alerts appear here.')
      ) : archived.length ? (
        <div className="space-y-2.5">{archived.slice(0, 50).map((n) => card(n, 'archived'))}</div>
      ) : (
        empty('Nothing archived', 'Archive alerts you want out of the way but not deleted.')
      )}
        </>
      )}
    </div>
  )
}
