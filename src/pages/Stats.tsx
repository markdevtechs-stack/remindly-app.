import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronDown, Lock, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Search, Settings2, Trash2, TrendingDown, TrendingUp } from 'lucide-react'
import { useActions, useApp, useNow, usePro, useTz } from '../state/app'
import { Button, Card, CircleBtn, Confirm, Field, PageHeader, Segmented, Sheet, cx, inputCls } from '../components/ui'
import { useRecap } from '../lib/useStats'
import { buildItems, inCategory, monthDays, nextStartKey, prevStartKey, periodStartKey, type Period } from '../lib/stats'
import { dayKey, fmtDateShort, weekdayOfKey, fmtTime, timeOfDay, zonedToUtc } from '../lib/time'
import { ATTENDANCE_KIND_LABEL, ATTENDANCE_LABEL, HISTORY_LABEL } from '../types'
import type { AttendanceKind, AttendanceRow, AttendanceStatus, CategoryRow, HistoryType } from '../types'
import { PROVIDERS } from '../lib/providers'

type Tab = 'overview' | 'calendar' | 'attendance' | 'history'
const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]
const STATUS_TONE: Record<AttendanceStatus, string> = { present: 'bg-success', absent: 'bg-error', not_counted: 'bg-sub/40' }

export default function StatsPage() {
  const tz = useTz()
  const now = useNow(60000)
  const [tab, setTab] = useState<Tab>('overview')
  const [period, setPeriod] = useState<Period>('week')
  const [anchor, setAnchor] = useState<string | null>(null)
  const [cat, setCat] = useState<string | 'all'>('all')
  const [manage, setManage] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const categories = useApp((s) => s.categories).filter((c) => !c.archived_at)
  const pro = usePro()
  const navigate = useNavigate()
  const upgrade = () => navigate('/plan')
  const r = useRecap(period, anchor, pro ? cat : 'all')
  const events = useApp((st) => st.events)
  const activities = useApp((st) => st.activities)
  const allCats = useApp((st) => st.categories)
  const allHistory = useApp((st) => st.history)
  const finished = useMemo(
    () => inCategory(buildItems(events, activities, allCats, allHistory), pro ? cat : 'all').filter((i) => i.completedAt !== null && i.completedAt >= r.range.start && i.completedAt < r.range.end).sort((a, b) => b.completedAt! - a.completedAt!),
    [events, activities, allCats, allHistory, pro, cat, r.range],
  )

  const startKey = r.range.startKey
  const isCurrent = startKey === periodStartKey(period, dayKey(now, tz))
  const go = (dir: -1 | 1) => dir < 0 && !pro ? upgrade() : setAnchor(dir < 0 ? prevStartKey(period, startKey) : nextStartKey(period, startKey))

  return (
    <div className="space-y-4 lg:max-w-2xl">
      <PageHeader
        title="Statistics"
        left={
          <Link to="/" aria-label="Back" className="md:hidden">
            <CircleBtn tabIndex={-1}>
              <ChevronLeft size={22} strokeWidth={1.8} />
            </CircleBtn>
          </Link>
        }
        right={
          <CircleBtn aria-label="Add something you finished" onClick={() => (pro ? setLogOpen(true) : upgrade())}>
            <Plus size={20} />
          </CircleBtn>
        }
      />

      <div className="flex items-center gap-2">
        <ViewMenu pro={pro} onLocked={upgrade} tab={tab} setTab={setTab} period={period} setPeriod={(p) => { setPeriod(p); setAnchor(null) }} />
      </div>

      {(tab === 'overview' || tab === 'attendance') && (
        <div className="flex items-center justify-between">
          <button aria-label="Previous" onClick={() => go(-1)} className="tap grid size-9 place-items-center rounded-full hover:bg-muted"><ChevronLeft size={19} /></button>
          <button onClick={() => setAnchor(null)} className="tap whitespace-nowrap text-center text-[14px] font-semibold tracking-tight">{r.range.label}</button>
          <button aria-label="Next" onClick={() => go(1)} disabled={isCurrent} className="tap grid size-9 place-items-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronRight size={19} /></button>
        </div>
      )}


      {pro && <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
        <Chip active={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
        {categories.map((c) => (
          <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
            <span className="size-2 rounded-full" style={{ background: c.color }} />
            {c.name}
          </Chip>
        ))}
        <button aria-label="Manage categories" onClick={() => setManage(true)} className="tap grid size-7 shrink-0 place-items-center rounded-full text-sub"><Settings2 size={15} /></button>
      </div>}

      {tab === 'overview' && <Overview r={r} period={period} pro={pro} onUpgrade={upgrade} finished={finished} />}
      {tab === 'calendar' && <CalendarTab pro={pro} onUpgrade={upgrade} cat={pro ? cat : 'all'} />}
      {tab === 'attendance' && <AttendanceTab r={r} cat={pro ? cat : 'all'} period={period} anchor={anchor} pro={pro} />}
      {tab === 'history' && <HistoryTab cat={cat} />}

      <LogSheet open={logOpen} onClose={() => setLogOpen(false)} defaultCat={cat === 'all' ? null : cat} />
      <ManageSheet open={manage} onClose={() => setManage(false)} />
    </div>
  )
}

function ViewMenu({ pro, onLocked, tab, setTab, period, setPeriod }: { pro: boolean; onLocked: () => void; tab: Tab; setTab: (t: Tab) => void; period: Period; setPeriod: (p: Period) => void }) {
  const [open, setOpen] = useState(false)
  const tabs: { value: Tab; label: string }[] = [{ value: 'overview', label: 'Overview' }, { value: 'calendar', label: 'Calendar' }, { value: 'attendance', label: 'Attendance' }, { value: 'history', label: 'Activity log' }]
  const item = (on: boolean, label: string, click: () => void, locked = false) => (
    <button key={label} role="option" aria-selected={on} onClick={locked ? () => { setOpen(false); onLocked() } : click} className={cx('tap flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px]', on ? 'bg-muted font-semibold' : 'hover:bg-muted/60')}>
      {label}
      {locked ? <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-sub"><Lock size={10} />Pro</span> : on && <Check size={15} />}
    </button>
  )
  return (
    <div className="relative">
      {open && <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />}
      <button onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} className="tap relative z-40 inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface pl-4 pr-3 text-[14px] font-semibold tracking-tight shadow-card">
        {tabs.find((t) => t.value === tab)?.label}
        {(tab === 'overview' || tab === 'attendance') && <span className="font-medium text-sub">{PERIODS.find((p) => p.value === period)?.label}</span>}
        <ChevronDown size={16} className={cx('text-sub transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="listbox" className="anim-fade absolute left-0 top-12 z-40 w-[220px] rounded-2xl border border-line bg-surface p-1.5 shadow-lg">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-sub">Show</p>
          {tabs.map((t) => item(t.value === tab, t.label, () => { setTab(t.value); if (t.value === 'calendar' || t.value === 'history') setOpen(false) }, t.value === 'history' && !pro))}
          {(tab === 'overview' || tab === 'attendance') && (
            <>
              <div className="mx-2 my-1.5 h-px bg-line" />
              <p className="px-3 pb-1 pt-1 text-[11px] font-medium uppercase tracking-wide text-sub">Period</p>
              {PERIODS.map((p) => item(p.value === period, p.label, () => setPeriod(p.value), !pro && (p.value === 'month' || p.value === 'year')))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cx('tap inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium', active ? 'border-ink bg-ink text-bg' : 'border-transparent bg-muted/70 text-sub hover:bg-muted')}>
      {children}
    </button>
  )
}

function Delta({ now, before, unit = '', invert = false, dark = false }: { now: number | null; before: number | null; unit?: string; invert?: boolean; dark?: boolean }) {
  if (now === null || before === null) return <span className={cx('text-xs', dark ? 'opacity-60' : 'text-sub')}>No earlier data</span>
  const d = now - before
  if (d === 0) return <span className="inline-flex items-center gap-1 text-xs text-sub"><Minus size={12} /> Same as before</span>
  const good = invert ? d < 0 : d > 0
  const Icon = d > 0 ? TrendingUp : TrendingDown
  return (
    <span className={cx('inline-flex items-center gap-1 text-xs font-medium', good ? 'text-success' : 'text-error')}>
      <Icon size={13} /> {d > 0 ? '+' : ''}{d}{unit} vs before
    </span>
  )
}

function Bar({ pct, tone = 'bg-accent' }: { pct: number | null; tone?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${pct ?? 0}%` }} />
    </div>
  )
}

function Overview({ r, period, pro, onUpgrade, finished }: { r: ReturnType<typeof useRecap>; period: Period; pro: boolean; onUpgrade: () => void; finished: { id: string; title: string; completedAt: number | null }[] }) {
  const tz = useTz()
  const t = r.tasks
  const empty = t.received === 0 && t.completed === 0 && r.attendance.total === 0 && t.remaining === 0
  const max = Math.max(1, ...r.buckets.flatMap((b) => [b.created, b.completed]))
  const label = 'text-[11px] font-medium uppercase tracking-[0.1em] text-sub'
  return (
    <div className="space-y-6 pt-1">
      <section>
        <p className={label}>Tasks finished</p>
        <p className="mt-1.5 text-[52px] font-light leading-none tracking-[-0.04em]">{t.rate === null ? '–' : <>{t.rate}<span className="ml-0.5 text-[22px] text-sub">%</span></>}</p>
        <div className="mt-3.5 h-[2px] overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-ink transition-[width] duration-700" style={{ width: `${t.rate ?? 0}%` }} />
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-[12px] text-sub">
          <span>{t.planned === 0 ? 'Nothing due yet.' : `${t.plannedDone} of ${t.planned} due ${period === 'day' ? 'today' : 'this ' + period}`}</span>
          {pro && <Delta now={t.rate} before={r.prevTasks.rate} unit="%" />}
        </div>
      </section>

      <section className="grid grid-cols-3 border-y border-line py-3.5 text-center">
        {[['Done', t.completed, ''], ['To do', t.remaining, ''], ['Late', t.overdue, t.overdue ? 'text-error' : '']].map(([l, v, tone], i) => (
          <div key={l as string} className={cx(i > 0 && 'border-l border-line')}>
            <p className={cx('text-[22px] font-light leading-none tracking-tight', tone as string)}>{v}</p>
            <p className="mt-1.5 text-[11.5px] text-sub">{l}</p>
          </div>
        ))}
      </section>

      {finished.length > 0 && (
        <section>
          <p className={label}>Finished {period === 'day' ? 'today' : 'this ' + period}</p>
          <div className="mt-2 divide-y divide-line">
            {finished.slice(0, pro ? 50 : 5).map((i) => (
              <div key={i.id} className="flex items-center gap-3 py-2.5">
                <Check size={15} className="shrink-0 text-success" strokeWidth={2.4} />
                <span className="min-w-0 flex-1 truncate text-[14px]">{i.title}</span>
                <span className="shrink-0 text-xs text-sub">{fmtDateShort(new Date(i.completedAt!), tz)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {pro && (
        <section>
          <div className="flex items-center justify-between">
            <p className={label}>Added and finished</p>
            <span className="flex items-center gap-3 text-[11px] text-sub">
              <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-ink/20" />Added</span>
              <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-ink" />Finished</span>
            </span>
          </div>
          <svg viewBox={`0 0 ${r.buckets.length * 20} 84`} className="mt-2 h-20 w-full" role="img" aria-label="Added and finished">
            {r.buckets.map((b, i) => (
              <g key={i} transform={`translate(${i * 20 + 4} 0)`}>
                <rect x="0" width="4" rx="2" y={70 - (b.created / max) * 64} height={Math.max(b.created ? 4 : 0, (b.created / max) * 64)} className="fill-ink/20" />
                <rect x="6" width="4" rx="2" y={70 - (b.completed / max) * 64} height={Math.max(b.completed ? 4 : 0, (b.completed / max) * 64)} className="fill-ink" />
                {(r.buckets.length <= 12 || i % 5 === 0) && <text x="5" y="82" textAnchor="middle" className="fill-sub" fontSize="7">{b.label}</text>}
              </g>
            ))}
          </svg>
          <p className="mt-1.5 text-[12px] text-sub">{t.received} added · {t.submitted} handed in · {t.cancelled} cancelled</p>
        </section>
      )}

      <section className="flex items-end justify-between border-t border-line pt-4">
        <div>
          <p className={label}>Attendance</p>
          <p className="mt-1 text-[12px] text-sub">{r.attendance.pct === null ? 'Nothing recorded yet' : `${r.attendance.present} present · ${r.attendance.absent} absent`}</p>
        </div>
        <p className="text-[22px] font-light leading-none tracking-tight">{r.attendance.pct === null ? '–' : `${r.attendance.pct}%`}</p>
      </section>

      {!pro && (
        <button onClick={onUpgrade} className="tap flex w-full items-center justify-between text-[13px] font-medium text-accent">
          <span className="inline-flex items-center gap-2"><Lock size={14} />Unlock charts, history and more</span>
          <ChevronRight size={16} />
        </button>
      )}

      {empty && <p className="text-center text-sm text-sub">Add a reminder or task and your numbers will show up here.</p>}
    </div>
  )
}

/* ------------------------------ calendar ------------------------------ */

const STATE_LABEL = { done: 'Done', late: 'Done late', missed: 'Missed', pending: 'Upcoming' } as const
const TYPE_LABEL: Record<string, string> = { task: 'Task', deadline: 'Deadline', reminder: 'Reminder', assignment: 'Assignment' }

function CalendarTab({ pro, onUpgrade, cat }: { pro: boolean; onUpgrade: () => void; cat: string }) {
  const tz = useTz()
  const now = useNow(60000)
  const events = useApp((st) => st.events)
  const activities = useApp((st) => st.activities)
  const categories = useApp((st) => st.categories)
  const history = useApp((st) => st.history)
  const todayKey = dayKey(now, tz)
  const [month, setMonth] = useState(periodStartKey('month', todayKey))
  const [openDay, setOpenDay] = useState<string | null>(null)
  const items = useMemo(() => inCategory(buildItems(events, activities, categories, history), cat), [events, activities, categories, history, cat])
  const days = useMemo(() => monthDays(items, month, tz, now.getTime()), [items, month, tz, now])
  const [y, m] = month.split('-').map(Number)
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (weekdayOfKey(month) + 6) % 7
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const isCurrent = month === periodStartKey('month', todayKey)
  const sel = openDay ? days.get(openDay) : undefined

  let done = 0, all = 0
  days.forEach((d) => { done += d.done; all += d.items.length - d.pending })
  const pct = all ? Math.round((done / all) * 100) : null
  const DOT: Record<string, string> = { green: 'bg-[#1f9d6b]', yellow: 'bg-[#e6a23c]', red: 'bg-[#dc5a5a]', pending: 'bg-ink/20' }
  const TINT: Record<string, string> = { green: 'bg-[#1f9d6b]/10', yellow: 'bg-[#e6a23c]/12', red: 'bg-[#dc5a5a]/10', pending: 'bg-muted' }

  return (
    <div className="space-y-7 pt-2">
      <div className="flex items-end justify-between px-1">
        <div>
          <p className="text-[13px] text-sub">{label}</p>
          <p className="mt-1 text-[44px] font-light leading-none tracking-tight">{pct === null ? '–' : pct}<span className="text-[20px] text-sub">{pct === null ? '' : '%'}</span></p>
          <p className="mt-2 text-[13px] text-sub">{all ? `${done} of ${all} finished` : 'Nothing due this month'}</p>
        </div>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" onClick={() => (pro ? setMonth(prevStartKey('month', month)) : onUpgrade())} className="tap grid size-9 place-items-center rounded-full text-sub hover:bg-muted"><ChevronLeft size={18} /></button>
          <button aria-label="Next month" disabled={!pro || isCurrent} onClick={() => setMonth(nextStartKey('month', month))} className="tap grid size-9 place-items-center rounded-full text-sub hover:bg-muted disabled:opacity-25"><ChevronRight size={18} /></button>
        </div>
      </div>

      <div>
        <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-medium uppercase tracking-wider text-sub/70">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: lead }, (_, i) => <span key={'b' + i} />)}
          {Array.from({ length: total }, (_, i) => {
            const key = `${month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
            const d = days.get(key)
            const today = key === todayKey
            return (
              <button key={key} onClick={() => (d ? (pro ? setOpenDay(key) : onUpgrade()) : undefined)} disabled={!d && !pro} aria-label={`${key}${d ? ', ' + d.items.length + ' items' : ''}`}
                className={cx('tap relative flex aspect-square flex-col items-center justify-center rounded-2xl text-[14px] transition-colors', d ? TINT[d.state] : '', today ? 'font-semibold text-ink' : d ? 'text-ink' : 'text-ink/70')}>
                <span className={cx(today && 'grid size-7 place-items-center rounded-full bg-ink text-bg')}>{i + 1}</span>
                {d && !today && <i className={cx('absolute bottom-1.5 size-1 rounded-full', DOT[d.state])} />}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-[12px] text-sub">
        {[['green', 'All done'], ['yellow', 'Half'], ['red', 'Late or missed'], ['pending', 'Upcoming']].map(([k, l]) => (
          <span key={k} className="inline-flex items-center gap-1.5"><i className={cx('size-1.5 rounded-full', DOT[k])} />{l}</span>
        ))}
      </div>
      {!pro && (
        <button onClick={onUpgrade} className="tap flex w-full items-center justify-between rounded-2xl bg-muted px-4 py-3.5 text-[13px] font-medium">
          <span className="inline-flex items-center gap-2"><Lock size={14} />Tap a day, edit and browse months</span>
          <span className="text-accent">Pro</span>
        </button>
      )}
      {sel && <DaySheet key={sel.key} day={sel} onClose={() => setOpenDay(null)} />}
    </div>
  )
}

function DaySheet({ day, onClose }: { day: ReturnType<typeof monthDays> extends Map<string, infer V> ? V : never; onClose: () => void }) {
  const actions = useActions()
  const categories = useApp((st) => st.categories).filter((c) => !c.archived_at)
  const events = useApp((st) => st.events)
  const [editing, setEditing] = useState<string | null>(null)
  const title = new Date(`${day.key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  const subject = (i: (typeof day.items)[number]) => i.context ?? categories.find((c) => c.id === i.categoryId)?.name ?? (i.provider !== 'personal' ? PROVIDERS[i.provider].name : null)
  return (
    <Sheet open onClose={onClose} title={title}>
      <div className="space-y-1">
        <p className="pb-2 text-[13px] text-sub">{day.done} done{day.late ? `, ${day.late} late` : ''}{day.missed ? `, ${day.missed} missed` : ''}{day.pending ? `, ${day.pending} upcoming` : ''}</p>
        <div className="divide-y divide-line">
          {day.items.map((i) => {
            const ev = i.source === 'personal' ? events.find((e) => e.id === i.id) : undefined
            const tone = i.state === 'done' ? 'bg-[#1f9d6b]' : i.state === 'late' ? 'bg-[#e6a23c]' : i.state === 'missed' ? 'bg-[#dc5a5a]' : 'bg-ink/20'
            return (
              <div key={i.id} className="py-3.5">
                <div className="flex items-center gap-3">
                  {ev ? (
                    <button aria-label={i.completedAt ? 'Mark as not done' : 'Mark as done'} onClick={() => actions.setComplete(ev.id, !ev.completed_at)} className={cx('tap grid size-6 shrink-0 place-items-center rounded-full border-2', ev.completed_at ? 'border-[#1f9d6b] bg-[#1f9d6b] text-white' : 'border-line')}>
                      {ev.completed_at && <Check size={13} strokeWidth={3} />}
                    </button>
                  ) : (
                    <i className={cx('ml-1 size-3 shrink-0 rounded-full', tone)} />
                  )}
                  <button disabled={!ev} onClick={() => setEditing(editing === i.id ? null : i.id)} className="min-w-0 flex-1 text-left">
                    <p className={cx('truncate text-[15px] font-medium', i.completedAt !== null && 'text-sub line-through')}>{i.title}</p>
                    <p className="truncate text-xs text-sub">{TYPE_LABEL[i.kind] ?? i.kind}{subject(i) ? ` · ${subject(i)}` : ''} · {STATE_LABEL[i.state]}</p>
                  </button>
                  {ev && <Pencil size={14} className="shrink-0 text-sub" />}
                </div>
                {ev && editing === i.id && (
                  <div className="mt-3 flex flex-wrap gap-1.5 pl-9">
                    <Chip active={!ev.category_id} onClick={() => actions.saveEvent({ ...ev, category_id: null })}>No subject</Chip>
                    {categories.map((c) => <Chip key={c.id} active={ev.category_id === c.id} onClick={() => actions.saveEvent({ ...ev, category_id: c.id })}><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {day.items.some((i) => i.source === 'app') && <p className="pt-3 text-xs text-sub">Items from your apps are read only here. Change them in their own app.</p>}
      </div>
    </Sheet>
  )
}

/* ------------------------------ attendance ------------------------------ */

function AttendanceTab({ r, cat, period, anchor, pro }: { r: ReturnType<typeof useRecap>; cat: string; period: Period; anchor: string | null; pro: boolean }) {
  const tz = useTz()
  const actions = useActions()
  const all = useApp((s) => s.attendance)
  const categories = useApp((s) => s.categories)
  const [edit, setEdit] = useState<AttendanceRow | 'new' | null>(null)
  void period; void anchor
  const rows = useMemo(
    () => all.filter((a) => { const t = +new Date(a.occurred_at); return t >= r.range.start && t < r.range.end && (cat === 'all' || a.category_id === cat) }).sort((a, b) => +new Date(b.occurred_at) - +new Date(a.occurred_at)),
    [all, r.range, cat],
  )
  const a = r.attendance
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[13px] font-medium text-sub">You attended</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight">{a.pct === null ? '–' : `${a.pct}%`}</p>
          </div>
          {pro && <Delta now={a.pct} before={r.prevAttendance.pct} unit="%" />}
        </div>
        <div className="mt-4"><Bar pct={a.pct} tone="bg-success" /></div>
        <p className="mt-2 text-xs text-sub">Based on the classes and meetings you marked present or absent.</p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {(['present', 'absent', 'not_counted'] as const).map((s) => (
            <div key={s} className="rounded-xl bg-muted py-2.5">
              <p className="text-[20px] font-semibold leading-none">{s === 'present' ? a.present : s === 'absent' ? a.absent : a.notCounted}</p>
              <p className="mt-1 text-[12px] text-sub">{ATTENDANCE_LABEL[s]}</p>
            </div>
          ))}
        </div>
      </Card>

      {pro ? (
        <Button variant="primary" icon={Plus} className="w-full" onClick={() => setEdit('new')}>Record a class or meeting</Button>
      ) : (
        <Link to="/plan" className="tap flex items-center gap-3 rounded-card border border-dashed border-line bg-surface px-5 py-4">
          <span className="grid size-9 place-items-center rounded-full bg-muted"><Lock size={16} /></span>
          <span className="flex-1"><span className="block text-[15px] font-medium">Record and edit attendance</span><span className="block text-xs text-sub">Add classes and meetings, and mark them present or absent, with Pro.</span></span>
          <ChevronRight size={16} className="text-sub" />
        </Link>
      )}

      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-sub">No attendance recorded for this period.</p>
      ) : (
        <Card className="divide-y divide-line/60">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-3 px-4 py-3">
              <span className={cx('size-2.5 shrink-0 rounded-full', STATUS_TONE[row.status])} />
              <button disabled={!pro} className="tap min-w-0 flex-1 text-left" onClick={() => setEdit(row)}>
                <p className="truncate text-[15px] font-medium">{row.title}</p>
                <p className="truncate text-xs text-sub">{ATTENDANCE_KIND_LABEL[row.kind]} · {fmtDateShort(row.occurred_at, tz)}, {fmtTime(row.occurred_at, tz)}{row.category_id ? ` · ${categories.find((c) => c.id === row.category_id)?.name ?? ''}` : ''}</p>
              </button>
              {pro ? <div className="flex gap-1">
                {(['present', 'absent', 'not_counted'] as const).map((s) => (
                  <button key={s} aria-label={`Mark ${ATTENDANCE_LABEL[s]}`} aria-pressed={row.status === s} onClick={() => actions.saveAttendance({ ...row, status: s })} className={cx('tap grid size-8 place-items-center rounded-full border text-[11px] font-semibold', row.status === s ? 'border-ink bg-ink text-bg' : 'border-line text-sub')}>
                    {s === 'present' ? 'P' : s === 'absent' ? 'A' : 'N'}
                  </button>
                ))}
              </div> : <span className="text-xs font-medium text-sub">{ATTENDANCE_LABEL[row.status]}</span>}
            </div>
          ))}
        </Card>
      )}
      {edit && <AttendanceSheet pro={pro} key={edit === 'new' ? 'new' : edit.id} row={edit === 'new' ? null : edit} defaultCat={cat === 'all' ? null : cat} onClose={() => setEdit(null)} />}
    </div>
  )
}

function AttendanceSheet({ pro, row, defaultCat, onClose }: { pro: boolean; row: AttendanceRow | null; defaultCat: string | null; onClose: () => void }) {
  const tz = useTz()
  const actions = useActions()
  const categories = useApp((s) => s.categories).filter((c) => !c.archived_at)
  const base = row ? new Date(row.occurred_at) : new Date()
  const [title, setTitle] = useState(row?.title ?? '')
  const [kind, setKind] = useState<AttendanceKind>(row?.kind ?? 'class')
  const [date, setDate] = useState(dayKey(base, tz))
  const [time, setTime] = useState(timeOfDay(base, tz))
  const [status, setStatus] = useState<AttendanceStatus>(row?.status ?? 'present')
  const [desc, setDesc] = useState(row?.description ?? '')
  const [category, setCategory] = useState<string | null>(row ? row.category_id : defaultCat)
  const [del, setDel] = useState(false)
  const valid = title.trim().length > 0 && date && time
  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={row ? 'Edit attendance' : 'Record attendance'}
        footer={
          <div className="flex gap-2">
            {row && <Button variant="secondary" icon={Trash2} onClick={() => setDel(true)} aria-label="Delete" />}
            <Button variant="primary" className="flex-1" disabled={!valid} onClick={() => { actions.saveAttendance({ id: row?.id, title: title.trim(), kind, occurred_at: zonedToUtc(date, time, tz).toISOString(), status, description: desc.trim() || null, category_id: category }); onClose() }}>Save</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Name"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Math class" className={inputCls} /></Field>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(ATTENDANCE_KIND_LABEL) as AttendanceKind[]).map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{ATTENDANCE_KIND_LABEL[k]}</Chip>)}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
            <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
            <Field label="Time"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} /></Field>
          </div>
          <Segmented value={status} onChange={setStatus} options={(['present', 'absent', 'not_counted'] as const).map((s) => ({ value: s, label: ATTENDANCE_LABEL[s] }))} />
          {pro && <div className="flex flex-wrap gap-1.5">
            <Chip active={category === null} onClick={() => setCategory(null)}>No category</Chip>
            {categories.map((c) => <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
          </div>}
          {pro && <Field label="Description (optional)"><input value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} /></Field>}
        </div>
      </Sheet>
      <Confirm open={del} title="Delete this record?" body="It will no longer count toward your attendance." confirmLabel="Delete" onCancel={() => setDel(false)} onConfirm={() => { if (row) actions.deleteAttendance(row.id); setDel(false); onClose() }} />
    </>
  )
}

/* -------------------------------- history -------------------------------- */

function HistoryTab({ cat }: { cat: string }) {
  const tz = useTz()
  const history = useApp((s) => s.history)
  const [q, setQ] = useState('')
  const [type, setType] = useState<HistoryType | 'all'>('all')
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return history
      .filter((h) => (type === 'all' || h.type === type) && (cat === 'all' || h.category_id === cat) && (!needle || h.title.toLowerCase().includes(needle)))
      .sort((a, b) => +new Date(b.at) - +new Date(a.at))
      .slice(0, 200)
  }, [history, q, type, cat])
  const types: HistoryType[] = ['created', 'received', 'completed', 'edited', 'cancelled', 'attendance', 'deadline']
  return (
    <div className="space-y-4">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sub" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your activity" className={cx(inputCls, 'pl-10')} />
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
        <Chip active={type === 'all'} onClick={() => setType('all')}>All</Chip>
        {types.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{HISTORY_LABEL[t]}</Chip>)}
      </div>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-sub">{history.length === 0 ? 'Everything you add, finish or change will be listed here.' : 'No matches.'}</p>
      ) : (
        <Card className="divide-y divide-line/60">
          {rows.map((h) => (
            <div key={h.id} className="px-4 py-3">
              <p className="truncate text-[15px] font-medium">{h.title}</p>
              <p className="text-xs text-sub">{HISTORY_LABEL[h.type]}{h.type === 'attendance' && h.detail ? `: ${ATTENDANCE_LABEL[h.detail as AttendanceStatus] ?? h.detail}` : ''} · {fmtDateShort(h.at, tz)}, {fmtTime(h.at, tz)}</p>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}

/* ---------------------------- log + categories ---------------------------- */

function LogSheet({ open, onClose, defaultCat }: { open: boolean; onClose: () => void; defaultCat: string | null }) {
  const tz = useTz()
  const actions = useActions()
  const categories = useApp((s) => s.categories).filter((c) => !c.archived_at)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(dayKey(new Date(), tz))
  const [category, setCategory] = useState<string | null>(defaultCat)
  const close = () => { setTitle(''); onClose() }
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Add something you finished"
      footer={<Button variant="primary" className="w-full" disabled={!title.trim()} onClick={() => { actions.logCompleted({ title: title.trim(), at: zonedToUtc(date, '12:00', tz).toISOString(), category_id: category }); close() }}>Save as completed</Button>}
    >
      <div className="space-y-4">
        <p className="text-sm text-sub">For work done offline or submitted somewhere Remindly can't see. It counts as one completed task.</p>
        <Field label="What did you finish?"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <div className="flex flex-wrap gap-1.5">
          <Chip active={category === null} onClick={() => setCategory(null)}>No category</Chip>
          {categories.map((c) => <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
        </div>
      </div>
    </Sheet>
  )
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b']
const APPS = ['google_classroom', 'teams', 'outlook', 'google_calendar', 'gmail', 'google_meet', 'google_tasks'] as const

function ManageSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const actions = useActions()
  const categories = useApp((s) => s.categories).filter((c) => !c.archived_at)
  const [editing, setEditing] = useState<Partial<CategoryRow> | null>(null)
  return (
    <Sheet open={open} onClose={() => { setEditing(null); onClose() }} title={editing ? (editing.id ? 'Edit category' : 'New category') : 'Categories'}>
      {editing ? (
        <div className="space-y-4">
          <Field label="Name"><input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} /></Field>
          <div className="flex gap-2">
            {COLORS.map((c) => <button key={c} aria-label={c} onClick={() => setEditing({ ...editing, color: c })} className={cx('size-8 rounded-full border-2', editing.color === c ? 'border-ink' : 'border-transparent')} style={{ background: c }} />)}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-sub">Include items from these apps automatically</p>
            <div className="flex flex-wrap gap-1.5">
              {APPS.map((a) => {
                const on = (editing.providers ?? []).includes(a as never)
                return <Chip key={a} active={on} onClick={() => setEditing({ ...editing, providers: on ? (editing.providers ?? []).filter((x) => x !== a) : [...(editing.providers ?? []), a as never] })}>{PROVIDERS[a]?.name ?? a}</Chip>
              })}
            </div>
          </div>
          <div className="flex gap-2">
            {editing.id && <Button variant="secondary" icon={Trash2} aria-label="Archive" onClick={() => { actions.setCategoryArchived(editing.id!, true); setEditing(null) }} />}
            <Button variant="primary" className="flex-1" disabled={!(editing.name ?? '').trim()} onClick={() => { actions.saveCategory({ ...editing, name: editing.name!.trim() }); setEditing(null) }}>Save</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-line/60 rounded-card border border-line">
            {categories.map((c) => (
              <button key={c.id} onClick={() => setEditing(c)} className="tap flex w-full items-center gap-3 px-4 py-3.5 text-left">
                <span className="size-3 rounded-full" style={{ background: c.color }} />
                <span className="flex-1 text-[15px] font-medium">{c.name}</span>
                <Pencil size={15} className="text-sub" />
              </button>
            ))}
          </div>
          <Button variant="primary" icon={Plus} className="w-full" onClick={() => setEditing({ name: '', color: COLORS[0], providers: [] })}>New category</Button>
          <p className="px-1 text-xs text-sub">Archiving hides a category but keeps its history.</p>
        </div>
      )}
    </Sheet>
  )
}
