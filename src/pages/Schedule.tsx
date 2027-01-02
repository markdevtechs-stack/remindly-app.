import { useMemo, useState } from 'react'
import { CalendarX, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react'
import { useActions, useApp, useConflicts, useNow, useReminderMap, useTz, useUi, useUnified } from '../state/app'
import { ConflictList } from '../components/Conflicts'
import { EventRowItem } from '../components/EventRow'
import { Button, EmptyState, PageHeader, Segmented, Skeleton, cx, inputCls } from '../components/ui'
import { addDays, dayKey, daysInMonth, fmtDayKey, weekdayOfKey } from '../lib/time'
import { dayHeading, groupByDay, isOverdue } from '../lib/select'
import { KIND_LABEL } from '../types'
import type { Kind, ProviderId } from '../types'
import { PROVIDERS } from '../lib/providers'

type View = 'today' | 'week' | 'calendar'

export default function SchedulePage() {
  const now = useNow()
  const tz = useTz()
  const actions = useActions()
  const { openCreate, openActions } = useUi()
  const conflicts = useConflicts(now)
  const hydrated = useApp((s) => s.hydrated)
  const all = useUnified()
  const remMap = useReminderMap()
  const today = dayKey(now, tz)

  const [view, setView] = useState<View>('today')
  const [q, setQ] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [source, setSource] = useState<ProviderId | 'all'>('all')
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [date, setDate] = useState('')
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))

  const activeFilters = (source !== 'all' ? 1 : 0) + (kind !== 'all' ? 1 : 0) + (date ? 1 : 0)
  const searching = q.trim().length > 0

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((e) => {
      if (source !== 'all' && e.provider !== source && !e.alsoIn.includes(source)) return false
      if (kind !== 'all' && e.kind !== kind) return false
      if (date && dayKey(e.starts_at, tz) !== date) return false
      if (needle && !`${e.title} ${e.location ?? ''} ${e.description ?? ''} ${e.notes ?? ''}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [all, source, kind, date, q, tz])

  const visible = useMemo(() => {
    if (searching || date) return filtered
    if (view === 'today') {
      return filtered.filter((e) => dayKey(e.starts_at, tz) === today || isOverdue(e, now))
    }
    if (view === 'week') {
      const end = addDays(today, 7)
      return filtered.filter((e) => {
        const k = dayKey(e.starts_at, tz)
        return (k >= today && k < end) || isOverdue(e, now)
      })
    }
    return filtered.filter((e) => dayKey(e.starts_at, tz) === selected)
  }, [filtered, view, today, selected, now, tz, searching, date])

  const groups = groupByDay(visible, tz)
  const sources = [...new Set(all.map((e) => e.provider))]

  const list = (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          {(view !== 'calendar' || searching || date) && (
            <h3 className="mb-2 flex items-baseline gap-2 text-[13px] font-semibold">
              {dayHeading(g.key, today) || fmtDayKey(g.key, { weekday: 'long' })}
              <span className="font-normal text-sub">{fmtDayKey(g.key, { month: 'short', day: 'numeric' })}</span>
            </h3>
          )}
          <div className="stagger space-y-2.5">
            {g.items.map((e) => (
              <EventRowItem key={e.id} ev={e} now={now} tz={tz} reminders={remMap.get(e.id)} onToggle={(id, d) => actions.setComplete(id, d)} onMore={openActions} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )

  const empty = (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <EmptyState
        icon={CalendarX}
        title={searching || activeFilters ? 'No matching events' : view === 'today' ? 'Nothing scheduled today' : view === 'week' ? 'A clear week ahead' : 'Nothing on this day'}
        body={searching || activeFilters ? 'Try a different search or clear your filters.' : 'Create a reminder or connect an application to see events here.'}
        action={
          searching || activeFilters ? (
            <Button
              onClick={() => {
                setQ('')
                setSource('all')
                setKind('all')
                setDate('')
              }}
            >
              Clear search and filters
            </Button>
          ) : (
            <Button variant="primary" onClick={() => openCreate(view === 'calendar' ? { prefill: { starts_at: new Date(`${selected}T09:00:00`).toISOString(), title: '' } } : {})}>
              Create
            </Button>
          )
        }
      />
    </div>
  )

  return (
    <div className="space-y-4 lg:max-w-4xl">
      <PageHeader title="Schedule" />

      <Segmented
        className="lg:max-w-md"
        value={view}
        onChange={(v) => {
          setView(v)
          setDate('')
        }}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'week', label: 'Week' },
          { value: 'calendar', label: 'Calendar' },
        ]}
      />

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events" aria-label="Search events" className={cx(inputCls, 'pl-9 pr-9')} />
          {q && (
            <button aria-label="Clear search" onClick={() => setQ('')} className="tap absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-sub hover:bg-muted">
              <X size={14} />
            </button>
          )}
        </div>
        <Button icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={cx(activeFilters > 0 && '!border-accent !text-accent')}>
          Filter{activeFilters > 0 ? ` · ${activeFilters}` : ''}
        </Button>
      </div>

      {showFilters && (
        <div className="anim-fade space-y-3 rounded-card border border-line bg-surface shadow-card p-3.5">
          <div>
            <p className="mb-1.5 text-xs font-medium text-sub">Application</p>
            <div className="flex flex-wrap gap-1.5">
              {(['all', ...sources] as (ProviderId | 'all')[]).map((s) => (
                <Chip key={s} on={source === s} onClick={() => setSource(s)}>
                  {s === 'all' ? 'All' : PROVIDERS[s].name}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-sub">Type</p>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'meeting', 'appointment', 'deadline', 'reminder', 'task'] as (Kind | 'all')[]).map((k) => (
                <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
                  {k === 'all' ? 'All' : KIND_LABEL[k]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex items-end gap-2">
            <label className="flex-1">
              <span className="mb-1.5 block text-xs font-medium text-sub">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cx(inputCls, "block min-w-0 max-w-full appearance-none text-left")} />
            </label>
            {date && (
              <Button variant="ghost" onClick={() => setDate('')}>
                Clear
              </Button>
            )}
          </div>
        </div>
      )}

      {conflicts.length > 0 && !searching && !date && (
        <section aria-label="Schedule conflicts" className="space-y-2">
          <h3 className="text-[13px] font-semibold">
            {conflicts.length} schedule conflict{conflicts.length === 1 ? '' : 's'}
          </h3>
          <ConflictList conflicts={conflicts} />
        </section>
      )}

      {!hydrated ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[84px] !rounded-card" />
          ))}
        </div>
      ) : view === 'calendar' && !searching && !date ? (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <MonthGrid month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} today={today} dots={new Set(filtered.map((e) => dayKey(e.starts_at, tz)))} />
          <div>
            <h3 className="mb-2 text-[13px] font-semibold">{fmtDayKey(selected)}</h3>
            {visible.length === 0 ? empty : list}
          </div>
        </div>
      ) : visible.length === 0 ? (
        empty
      ) : (
        list
      )}
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx('tap rounded-full border px-3 py-1 text-[13px]', on ? 'border-transparent bg-ink font-medium text-bg' : 'border-line text-sub hover:bg-muted')}>
      {children}
    </button>
  )
}

function MonthGrid({ month, setMonth, selected, setSelected, today, dots }: { month: string; setMonth: (m: string) => void; selected: string; setSelected: (k: string) => void; today: string; dots: Set<string> }) {
  const [y, m] = month.split('-').map(Number)
  const first = `${month}-01`
  const lead = weekdayOfKey(first)
  const total = daysInMonth(y, m)
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    setMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  return (
    <div className="rounded-card border border-line bg-surface shadow-card p-3.5 ">
      <div className="mb-2 flex items-center justify-between">
        <button aria-label="Previous month" onClick={() => shift(-1)} className="tap grid size-8 place-items-center rounded-full text-sub hover:bg-muted">
          <ChevronLeft size={18} />
        </button>
        <p className="text-sm font-semibold">{fmtDayKey(first, { month: 'long', year: 'numeric' })}</p>
        <button aria-label="Next month" onClick={() => shift(1)} className="tap grid size-8 place-items-center rounded-full text-sub hover:bg-muted">
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-sub">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((k, i) =>
          k ? (
            <button
              key={k}
              onClick={() => setSelected(k)}
              aria-label={fmtDayKey(k)}
              aria-pressed={selected === k}
              className={cx(
                'tap relative mx-auto grid size-10 place-items-center rounded-full text-sm',
                selected === k ? 'bg-ink font-semibold text-bg' : k === today ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-muted',
              )}
            >
              {+k.slice(8)}
              {dots.has(k) && <span className={cx('absolute bottom-1 size-1 rounded-full', selected === k ? 'bg-bg' : 'bg-accent')} />}
            </button>
          ) : (
            <span key={`b${i}`} />
          ),
        )}
      </div>
    </div>
  )
}
