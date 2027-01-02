import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRecap } from '../lib/useStats'
import { AlertTriangle, Bell, Check, ClipboardCheck, ChevronRight, ExternalLink, FileText, Megaphone, MoreHorizontal, Pin, Plus, Search, Sparkles, Video } from 'lucide-react'
import { useActions, useApp, useConflicts, useNow, useReminderMap, useTz, useUi, useUnified } from '../state/app'
import { ASSISTANT_ENABLED } from '../lib/features'
import { Badge, CircleBtn, cx } from '../components/ui'
import { EventRowItem, KIND_ICON } from '../components/EventRow'
import { addDays, agoShort, dayKey, fmtDateShort, fmtDayKey, fmtTime, greeting, relativeFromNow } from '../lib/time'
import { activityStatus, workHighlights } from '../lib/work'
import { ACTIVITY_LABEL } from '../types'
import type { ActivityRow } from '../types'
import { isUpcoming } from '../lib/select'
import { buildOverview } from '../lib/overview'
import { PROVIDERS, logoFor } from '../lib/providers'
import { KIND_LABEL } from '../types'
import type { UnifiedEvent } from '../lib/dedupe'

export default function HomePage() {
  const now = useNow()
  const tz = useTz()
  const { openCreate, openSearch, openAssistant, openActions } = useUi()
  const actions = useActions()
  const hydrated = useApp((s) => s.hydrated)
  const unread = useApp((s) => s.notifications.filter((n) => n.status === 'active').length)
  const events = useUnified()
  const remMap = useReminderMap()
  const conflicts = useConflicts(now)
  const activities = useApp((s) => s.activities)
  const work = workHighlights(activities, now, tz)
  const dueSoon = work.tasks.length

  const upcoming = events.filter((e) => isUpcoming(e, now))
  const today = dayKey(now, tz)
  const overview = buildOverview(events, now, tz)
  const shown = new Set([overview.next?.id, ...overview.attention.slice(0, 4).map((x) => x.ev.id)])
  const coming = upcoming.filter((e) => !shown.has(e.id))
  const integrations = useApp((s) => s.integrations)
  const linked = integrations.filter((i) => i.status !== 'disconnected')
  const needsAttention = linked.filter((i) => i.status === 'permission_expired').length
  const allSynced = linked.every((i) => i.status === 'connected' && !!i.last_synced_at)
  const recentDone = events.filter((e) => e.completed_at && Date.now() - new Date(e.completed_at).getTime() < 7 * 86400000).sort((a, b) => +new Date(b.completed_at!) - +new Date(a.completed_at!))
  const hasWork = work.announcements.length + work.tasks.length + work.files.length > 0
  const hasOverview = hasWork || !!overview.next || overview.attention.length > 0 || conflicts.length > 0

  const tools = (
    <>
      <CircleBtn aria-label="Search" onClick={openSearch}>
        <Search size={18} />
      </CircleBtn>
      {ASSISTANT_ENABLED && (
        <CircleBtn aria-label="Assistant" onClick={openAssistant}>
          <Sparkles size={18} />
        </CircleBtn>
      )}
    </>
  )

  const glance = useRecap('week', null, 'all')
  const [page, setPage] = useState(0)
  const weekCard = (
    <div className="relative rounded-card border border-line bg-surface shadow-card">
      <div
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-card"
        onScroll={(e) => {
          const el = e.currentTarget
          const p = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
          if (p !== page) setPage(p)
        }}
      >
        <Link to="/schedule" className="tap block w-full shrink-0 snap-center p-4">
          <p className="mb-3 text-[13px] font-medium text-sub">This week</p>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => {
              const key = addDays(today, i)
              const has = events.some((e) => !e.completed_at && dayKey(e.starts_at, tz) === key)
              return (
                <div key={key} className={cx('flex flex-col items-center gap-1 rounded-full py-2', i === 0 && 'bg-ink text-bg')}>
                  <span className={cx('text-[10.5px] font-medium uppercase', i === 0 ? 'opacity-70' : 'text-sub')}>{fmtDayKey(key, { weekday: 'short' }).slice(0, 3)}</span>
                  <span className="text-[15px] font-semibold">{Number(key.slice(8, 10))}</span>
                  <span className={cx('size-1.5 rounded-full', has ? (i === 0 ? 'bg-bg' : 'bg-accent') : 'bg-transparent')} />
                </div>
              )
            })}
          </div>
        </Link>
        <Link to="/stats" className="tap block w-full shrink-0 snap-center p-4">
          <p className="mb-3 text-[13px] font-medium text-sub">Your week in numbers</p>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[
              { v: glance.tasks.rate === null ? 'None' : `${glance.tasks.rate}%`, l: 'Productivity' },
              { v: String(glance.tasks.completed), l: 'Completed' },
              { v: String(glance.tasks.remaining), l: 'Open' },
              { v: glance.attendance.pct === null ? 'None' : `${glance.attendance.pct}%`, l: 'Attendance' },
            ].map((m) => (
              <div key={m.l} className="flex flex-col items-center justify-center rounded-2xl bg-muted py-2.5" style={{ minHeight: 72 }}>
                <span className="text-[18px] font-semibold leading-none tracking-tight">{m.v}</span>
                <span className="mt-1.5 text-[10.5px] font-medium text-sub">{m.l}</span>
              </div>
            ))}
          </div>
        </Link>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex justify-center gap-1" aria-hidden>
        {[0, 1].map((i) => (
          <span key={i} className={cx('size-1 rounded-full transition-colors', page === i ? 'bg-ink/70' : 'bg-ink/20')} />
        ))}
      </div>
    </div>
  )

  const appsCard = (
  <>
  {linked.length === 0 ? (
    <Link to="/settings#apps" className="tap block rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center -space-x-2">
        {(['google_classroom', 'teams', 'google_calendar', 'outlook', 'gmail'] as const).map((id) => (
          <span key={id} className="grid size-10 place-items-center rounded-full border-2 border-surface bg-white shadow-sm">
            <img src={logoFor(id)} alt="" className="size-5 object-contain" />
          </span>
        ))}
      </div>
      <p className="mt-4 text-[17px] font-semibold tracking-tight">Bring your classes and meetings here</p>
      <p className="mt-1 text-sm leading-snug text-sub">Connect Classroom, Teams, Calendar and more, and Remindly will keep every deadline in one place.</p>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
        Connect an app <ChevronRight size={16} />
      </span>
    </Link>
  ) : (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <div className="px-5 pb-2 pt-5">
        <p className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          {needsAttention > 0 ? (
            <>
              <span className="grid size-5 place-items-center rounded-full bg-warning text-white">
                <AlertTriangle size={12} strokeWidth={2.6} />
              </span>
              {needsAttention} app{needsAttention === 1 ? '' : 's'} need{needsAttention === 1 ? 's' : ''} attention
            </>
          ) : allSynced ? (
            <>
              <span className="grid size-5 place-items-center rounded-full bg-success text-white">
                <Check size={13} strokeWidth={3} />
              </span>
              You're all caught up
            </>
          ) : (
            'Getting your apps ready'
          )}
        </p>
      </div>
      <div className="divide-y divide-line">
        {linked.map((i) => {
          const info = PROVIDERS[i.provider]
          const logo = logoFor(i.provider)
          const Icon = info.icon
          const bad = i.status === 'permission_expired'
          const line = bad ? 'Sign-in expired. Reconnect to keep syncing.' : i.status === 'synchronizing' ? 'Syncing…' : i.last_synced_at ? `Nothing new · checked ${agoShort(i.last_synced_at, now)}` : 'Waiting for the first sync'
          return (
            <Link key={i.id} to={`/apps/${i.provider}`} className="tap flex items-center gap-3 px-5 py-3 hover:bg-muted/50">
              <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-white">{logo ? <img src={logo} alt="" className="size-5 object-contain" /> : <Icon size={18} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{info.name}</span>
                <span className={cx('block truncate text-xs', bad ? 'text-warning' : 'text-sub')}>{line}</span>
                <span className="block truncate text-xs text-sub/80">Watches {info.provides.slice(0, 3).join(', ').toLowerCase()}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-sub" />
            </Link>
          )
        })}
      </div>
      <Link to="/settings#apps" className="tap flex items-center justify-between rounded-b-card border-t border-line px-5 py-3.5 text-sm font-medium text-accent hover:bg-muted/50">
        {linked.length < 7 ? 'Connect more apps' : 'Manage apps'} <ChevronRight size={16} />
      </Link>
    </div>
  )}
  </>
  )

  return (
    <div className="lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10">
    <div className="space-y-7">
      <div className="flex items-center justify-between md:hidden">
        <CircleBtn aria-label="Add reminder" onClick={() => openCreate()}>
          <Plus size={20} strokeWidth={2} />
        </CircleBtn>
        <div className="flex items-center gap-2">
          {tools}
          <Link to="/reminders" aria-label="My reminders" className="tap relative grid size-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-card">
            <Bell size={18} />
            {unread > 0 && <span className="absolute right-3 top-3 size-2 rounded-full bg-error ring-2 ring-surface" />}
          </Link>
        </div>
      </div>

      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-sub">{fmtDayKey(today, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-tight">{greeting(now, tz)}</h1>
          <p className="mt-0.5 text-[15px] text-sub">
            {!hydrated
              ? 'Loading your schedule…'
              : work.newCount > 0 || dueSoon > 0
                ? [work.newCount > 0 && `${work.newCount} new from your apps`, dueSoon > 0 && `${dueSoon} to do`, overview.todayCount > 0 && `${overview.todayCount} today`].filter(Boolean).join(' · ')
                : overview.todayCount === 0
                  ? 'Nothing left on your schedule today.'
                  : `You have ${overview.todayCount} thing${overview.todayCount === 1 ? '' : 's'} coming up today.`}
          </p>
        </div>
        <div className="flex items-center gap-2 max-md:hidden">
          {tools}
        </div>
      </header>

      <div className="lg:hidden">{weekCard}</div>

      {hydrated && hasOverview && (
        <section aria-label="Your day" className="anim-fade overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {work.announcements.map((a) => (
            <ActivityRowCompact key={a.id} a={a} now={now} tz={tz} />
          ))}
          {work.tasks.map((a) => (
            <ActivityRowCompact key={a.id} a={a} now={now} tz={tz} />
          ))}
          {overview.next && <NextUp ev={overview.next} now={now} tz={tz} onMore={openActions} />}
          {work.files.map((a) => (
            <ActivityRowCompact key={a.id} a={a} now={now} tz={tz} />
          ))}
          {overview.attention.slice(0, hasWork ? 2 : 4).map(({ ev, reason }) => (
            <AttentionRow key={ev.id} ev={ev} reason={reason} tz={tz} onDone={(id) => actions.setComplete(id, true)} onMore={openActions} />
          ))}
          {conflicts.length > 0 && (
            <Link to="/schedule" className="tap flex items-center gap-3 border-t border-line px-4 py-3 text-sm hover:bg-muted/60">
              <AlertTriangle size={16} className="shrink-0 text-warning" />
              <span className="flex-1">
                {conflicts.length} schedule conflict{conflicts.length === 1 ? '' : 's'}
              </span>
              <ChevronRight size={16} className="text-sub" />
            </Link>
          )}
        </section>
      )}

      {hydrated && !hasOverview && coming.length === 0 && (
        <div className="anim-fade space-y-4">
          {/* desktop: placeholder (week + apps live in the right column) */}
          <div className="hidden flex-col items-center rounded-card border border-dashed border-line px-6 py-20 text-center lg:flex">
            <span className="grid size-14 place-items-center rounded-full bg-muted text-sub">
              <ClipboardCheck size={26} strokeWidth={1.5} />
            </span>
            <p className="mt-4 text-[16px] font-medium">Your tasks will show up here</p>
            <p className="mt-1 max-w-xs text-sm leading-snug text-sub">Reminders you add and work from your connected apps will appear in this space.</p>
          </div>

          {/* mobile: one merged card */}
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card lg:hidden [&>.m>*]:!rounded-none [&>.m>*]:!border-0 [&>.m>*]:!shadow-none">
            <div className="m">{appsCard}</div>
            <div className="flex flex-col items-center px-6 py-7 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-muted text-sub">
                <ClipboardCheck size={22} strokeWidth={1.5} />
              </span>
              <p className="mt-3 text-[16px] font-medium">Your tasks will show up here</p>
              <p className="mt-1 max-w-xs text-sm leading-snug text-sub">Reminders you add and work from your connected apps will appear in this space.</p>
            </div>
          </div>
        </div>
      )}

      {hydrated && coming.length > 0 && (
        <section>
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 className="text-[17px] font-semibold tracking-tight">Coming up</h2>
            <Link to="/schedule" className="tap text-[13px] font-medium text-accent">
              Open schedule
            </Link>
          </div>
          <div className="stagger space-y-2.5">
            {coming.slice(0, 6).map((e) => (
              <EventRowItem key={e.id} ev={e} now={now} tz={tz} reminders={remMap.get(e.id)} onToggle={(id, d) => actions.setComplete(id, d)} onMore={openActions} />
            ))}
          </div>
        </section>
      )}
      {hydrated && recentDone.length > 0 && (
        <section>
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 className="text-[17px] font-semibold tracking-tight">Completed</h2>
            <Link to="/reminders?tab=done" className="tap text-[13px] font-medium text-accent">
              See all
            </Link>
          </div>
          <div className="space-y-2.5">
            {recentDone.slice(0, 3).map((e) => (
              <EventRowItem key={e.id} ev={e} now={now} tz={tz} reminders={remMap.get(e.id)} onToggle={(id, d) => actions.setComplete(id, d)} onMore={openActions} />
            ))}
          </div>
        </section>
      )}
    </div>
    <aside className="sticky top-8 hidden space-y-4 lg:block">
      {weekCard}
      {appsCard}
    </aside>
    </div>
  )
}

function ActivityRowCompact({ a, now, tz }: { a: ActivityRow; now: Date; tz: string }) {
  const actions = useActions()
  const prov = PROVIDERS[a.provider]
  const status = activityStatus(a, now)
  const Icon = a.type === 'file' ? FileText : a.type === 'announcement' || a.type === 'mention' ? Megaphone : prov.icon
  const badge = status === 'overdue' ? { t: 'Overdue', tone: 'error' as const } : a.change === 'rescheduled' ? { t: 'Date changed', tone: 'warning' as const } : a.priority === 'high' ? { t: 'Urgent', tone: 'error' as const } : !a.read_at ? { t: 'New', tone: 'accent' as const } : null
  return (
    <div className={cx('flex items-center gap-3 px-4 py-3', 'border-t border-line first:border-t-0')}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: prov.tile, color: prov.tint }}>
        <Icon size={18} />
      </span>
      <Link to="/notifications" className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[15px] font-medium leading-snug">{a.title}</p>
        <p className="truncate text-xs text-sub">
          {ACTIVITY_LABEL[a.type]} · {prov.name}
          {a.context ? ` · ${a.context}` : ''}
          {a.due_at ? ` · due ${fmtDateShort(a.due_at, tz)}, ${fmtTime(a.due_at, tz)}` : ''}
        </p>
      </Link>
      {badge && <Badge tone={badge.tone}>{badge.t}</Badge>}
      {a.source_url && (
        <a href={a.source_url} target="_blank" rel="noreferrer" aria-label={`Open ${a.title} in ${prov.name}`} onClick={() => actions.setActivityRead(a.id, true)} className="tap grid size-10 shrink-0 place-items-center rounded-full text-sub hover:bg-muted">
          <ExternalLink size={16} />
        </a>
      )}
    </div>
  )
}

function NextUp({ ev, now, tz, onMore }: { ev: UnifiedEvent; now: Date; tz: string; onMore: (id: string) => void }) {
  const Icon = KIND_ICON[ev.kind]
  const prov = PROVIDERS[ev.provider]
  const join = ev.meeting_link
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: prov.tile, color: prov.tint }}>
        <Icon size={18} />
      </span>
      <Link to={`/event/${ev.id}`} className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wider text-sub">Next up · {relativeFromNow(ev.starts_at, now)}</p>
        <p className="line-clamp-2 text-[15px] font-medium leading-snug">{ev.title}</p>
        <p className="truncate text-[13px] text-sub">
          {fmtTime(ev.starts_at, tz)} · {KIND_LABEL[ev.kind]} · {prov.name}
        </p>
      </Link>
      {join && (
        <a href={join} target="_blank" rel="noreferrer" aria-label="Join meeting" className="tap grid size-10 shrink-0 place-items-center rounded-full bg-ink text-bg">
          <Video size={16} />
        </a>
      )}
      <button aria-label="Actions" onClick={() => onMore(ev.id)} className="tap grid size-10 shrink-0 place-items-center rounded-full text-sub hover:bg-muted">
        <MoreHorizontal size={18} />
      </button>
    </div>
  )
}

function AttentionRow({ ev, reason, tz, onDone, onMore }: { ev: UnifiedEvent; reason: string; tz: string; onDone: (id: string) => void; onMore: (id: string) => void }) {
  const tone = reason === 'Overdue' ? 'error' : reason === 'Due soon' ? 'warning' : 'neutral'
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
      {ev.provider === 'personal' ? (
        <button aria-label={`Complete ${ev.title}`} onClick={() => onDone(ev.id)} className="tap grid size-10 shrink-0 place-items-center rounded-full border border-line text-sub hover:border-success hover:text-success">
          <Check size={15} />
        </button>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center text-sub">{ev.pinned ? <Pin size={15} /> : null}</span>
      )}
      <Link to={`/event/${ev.id}`} className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-medium leading-snug">{ev.title}</p>
        <p className="truncate text-xs text-sub">
          {fmtDayKey(dayKey(ev.starts_at, tz), { month: 'short', day: 'numeric' })}, {fmtTime(ev.starts_at, tz)}
        </p>
      </Link>
      <Badge tone={tone}>{reason}</Badge>
      <button aria-label="Actions" onClick={() => onMore(ev.id)} className="tap -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-sub hover:bg-muted">
        <MoreHorizontal size={17} />
      </button>
    </div>
  )
}
