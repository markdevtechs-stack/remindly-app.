import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Search, Settings2, Trash2, TrendingDown, TrendingUp } from 'lucide-react'
import { useActions, useApp, useNow, useTz } from '../state/app'
import { Button, Card, CircleBtn, Confirm, Field, PageHeader, Segmented, Sheet, cx, inputCls } from '../components/ui'
import { useRecap } from '../lib/useStats'
import { nextStartKey, prevStartKey, periodStartKey, type Period } from '../lib/stats'
import { dayKey, fmtDateShort, fmtTime, timeOfDay, zonedToUtc } from '../lib/time'
import { ATTENDANCE_KIND_LABEL, ATTENDANCE_LABEL, HISTORY_LABEL } from '../types'
import type { AttendanceKind, AttendanceRow, AttendanceStatus, CategoryRow, HistoryType } from '../types'
import { PROVIDERS } from '../lib/providers'

type Tab = 'overview' | 'attendance' | 'history'
const PERIODS: { value: Period; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]
const STATUS_TONE: Record<AttendanceStatus, string> = { present: 'bg-success', absent: 'bg-error', not_counted: 'bg-sub/40' }
const KIND_NAME: Record<string, string> = { task: 'Tasks', deadline: 'Deadlines', reminder: 'Reminders', assignment: 'Assignments' }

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
  const r = useRecap(period, anchor, cat)

  const startKey = r.range.startKey
  const isCurrent = startKey === periodStartKey(period, dayKey(now, tz))
  const go = (dir: -1 | 1) => setAnchor(dir < 0 ? prevStartKey(period, startKey) : nextStartKey(period, startKey))

  return (
    <div className="space-y-5 lg:max-w-2xl">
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
          <CircleBtn aria-label="Log an activity" onClick={() => setLogOpen(true)}>
            <Plus size={20} />
          </CircleBtn>
        }
      />

      <div className="flex items-center gap-2">
        <ViewMenu tab={tab} setTab={setTab} period={period} setPeriod={(p) => { setPeriod(p); setAnchor(null) }} />
      </div>

      {tab !== 'history' && (
        <div className="flex items-center justify-between">
          <button aria-label="Previous" onClick={() => go(-1)} className="tap grid size-9 place-items-center rounded-full hover:bg-muted"><ChevronLeft size={19} /></button>
          <button onClick={() => setAnchor(null)} className="tap whitespace-nowrap text-center text-[14px] font-semibold tracking-tight">{r.range.label}</button>
          <button aria-label="Next" onClick={() => go(1)} disabled={isCurrent} className="tap grid size-9 place-items-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronRight size={19} /></button>
        </div>
      )}


      <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
        <Chip active={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
        {categories.map((c) => (
          <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
            <span className="size-2 rounded-full" style={{ background: c.color }} />
            {c.name}
          </Chip>
        ))}
        <button aria-label="Manage categories" onClick={() => setManage(true)} className="tap grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-sub"><Settings2 size={15} /></button>
      </div>

      {tab === 'overview' && <Overview r={r} period={period} />}
      {tab === 'attendance' && <AttendanceTab r={r} cat={cat} period={period} anchor={anchor} />}
      {tab === 'history' && <HistoryTab cat={cat} />}

      <LogSheet open={logOpen} onClose={() => setLogOpen(false)} defaultCat={cat === 'all' ? null : cat} />
      <ManageSheet open={manage} onClose={() => setManage(false)} />
    </div>
  )
}

function ViewMenu({ tab, setTab, period, setPeriod }: { tab: Tab; setTab: (t: Tab) => void; period: Period; setPeriod: (p: Period) => void }) {
  const [open, setOpen] = useState(false)
  const tabs: { value: Tab; label: string }[] = [{ value: 'overview', label: 'Overview' }, { value: 'attendance', label: 'Attendance' }, { value: 'history', label: 'History' }]
  const item = (on: boolean, label: string, click: () => void) => (
    <button key={label} role="option" aria-selected={on} onClick={click} className={cx('tap flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px]', on ? 'bg-muted font-semibold' : 'hover:bg-muted/60')}>
      {label}
      {on && <Check size={15} />}
    </button>
  )
  return (
    <div className="relative">
      {open && <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />}
      <button onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} className="tap relative z-40 inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface pl-4 pr-3 text-[14px] font-semibold tracking-tight shadow-card">
        {tabs.find((t) => t.value === tab)?.label}
        {tab !== 'history' && <span className="font-medium text-sub">{PERIODS.find((p) => p.value === period)?.label}</span>}
        <ChevronDown size={16} className={cx('text-sub transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="listbox" className="anim-fade absolute left-0 top-12 z-40 w-[220px] rounded-2xl border border-line bg-surface p-1.5 shadow-lg">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-sub">Show</p>
          {tabs.map((t) => item(t.value === tab, t.label, () => setTab(t.value)))}
          {tab !== 'history' && (
            <>
              <div className="mx-2 my-1.5 h-px bg-line" />
              <p className="px-3 pb-1 pt-1 text-[11px] font-medium uppercase tracking-wide text-sub">Period</p>
              {PERIODS.map((p) => item(p.value === period, p.label, () => setPeriod(p.value)))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cx('tap inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium', active ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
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

function Ring({ pct }: { pct: number | null }) {
  const R = 38, C = 2 * Math.PI * R
  return (
    <svg viewBox="0 0 96 96" className="size-[92px] shrink-0 -rotate-90" aria-hidden>
      <circle cx="48" cy="48" r={R} fill="none" strokeWidth="9" className="stroke-bg/15" />
      <circle cx="48" cy="48" r={R} fill="none" strokeWidth="9" strokeLinecap="round" className="stroke-bg transition-[stroke-dashoffset] duration-700" strokeDasharray={C} strokeDashoffset={C * (1 - (pct ?? 0) / 100)} />
    </svg>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="px-3 py-4 text-center">
      <p className={cx('text-[26px] font-semibold leading-none tracking-tight', tone)}>{value}</p>
      <p className="mt-1.5 text-[12px] text-sub">{label}</p>
    </div>
  )
}

function Bar({ pct, tone = 'bg-accent' }: { pct: number | null; tone?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${pct ?? 0}%` }} />
    </div>
  )
}

function Overview({ r, period }: { r: ReturnType<typeof useRecap>; period: Period }) {
  const t = r.tasks
  const empty = t.received === 0 && t.completed === 0 && r.attendance.total === 0 && t.remaining === 0
  const max = Math.max(1, ...r.buckets.flatMap((b) => [b.created, b.completed]))
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-bg">
        <div className="flex items-center gap-5">
          <Ring pct={t.rate} />
          <div className="min-w-0">
            <p className="text-[13px] font-medium opacity-60">Productivity</p>
            <p className="mt-0.5 text-[44px] font-semibold leading-none tracking-tight">{t.rate === null ? 'None' : `${t.rate}%`}</p>
            <div className="mt-2 text-[12px] opacity-80"><Delta now={t.rate} before={r.prevTasks.rate} unit="%" dark /></div>
          </div>
        </div>
        <p className="mt-4 text-[12.5px] leading-snug opacity-60">{t.planned === 0 ? 'Nothing was due in this period.' : `${t.plannedDone} of ${t.planned} due ${period === 'day' ? 'today' : 'this ' + period} finished. Cancelled items are left out.`}</p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <Stat label="Completed" value={t.completed} tone="text-success" />
        <Stat label="Open" value={t.remaining} />
        <Stat label="Overdue" value={t.overdue} tone={t.overdue ? 'text-error' : undefined} />
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {[['Received', t.received], ['Submitted', t.submitted], ['Cancelled', t.cancelled]].map(([l, v]) => (
          <span key={l as string} className="shrink-0 rounded-full bg-muted px-3.5 py-2 text-[13px] text-sub"><b className="mr-1.5 font-semibold text-ink">{v}</b>{l}</span>
        ))}
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[15px] font-semibold tracking-tight">Created and completed</p>
          <span className="flex items-center gap-3 text-xs text-sub">
            <span className="inline-flex items-center gap-1"><i className="size-2 rounded-full bg-ink/25" />Created</span>
            <span className="inline-flex items-center gap-1"><i className="size-2 rounded-full bg-accent" />Completed</span>
          </span>
        </div>
        <svg viewBox={`0 0 ${r.buckets.length * 20} 84`} className="h-28 w-full" role="img" aria-label="Created and completed per day">
          {r.buckets.map((b, i) => (
            <g key={i} transform={`translate(${i * 20 + 3} 0)`}>
              <rect x="0" width="6" rx="3" y={70 - (b.created / max) * 64} height={Math.max(b.created ? 4 : 0, (b.created / max) * 64)} className="fill-ink/25" />
              <rect x="7" width="6" rx="3" y={70 - (b.completed / max) * 64} height={Math.max(b.completed ? 4 : 0, (b.completed / max) * 64)} className="fill-accent" />
              {(r.buckets.length <= 12 || i % 5 === 0) && <text x="6.5" y="82" textAnchor="middle" className="fill-sub" fontSize="7">{b.label}</text>}
            </g>
          ))}
        </svg>
      </Card>

      <Card className="divide-y divide-line/60">
        <Row label="Attendance" value={r.attendance.pct === null ? 'None' : `${r.attendance.pct}%`} note={<Delta now={r.attendance.pct} before={r.prevAttendance.pct} unit="%" />} />
        <Row label="Meetings attended" value={r.attendance.meetingsAttended} />
        <Row label="Activities recorded" value={r.activities} />
        <Row label="Completed before" value={r.prevTasks.completed} note={<Delta now={t.completed} before={r.prevTasks.completed} />} />
      </Card>

      {r.breakdown.length > 0 && (
        <Card className="space-y-3 p-5">
          <p className="text-[15px] font-semibold tracking-tight">What came in</p>
          {r.breakdown.map((b) => (
            <div key={b.kind}>
              <div className="mb-1 flex justify-between text-[13px]"><span>{KIND_NAME[b.kind] ?? b.kind}</span><span className="text-sub">{b.count}</span></div>
              <Bar pct={Math.round((b.count / r.breakdown[0].count) * 100)} tone="bg-ink/70" />
            </div>
          ))}
        </Card>
      )}

      {empty && <p className="px-2 pb-2 text-center text-sm text-sub">Nothing here yet. Add tasks, mark attendance, or tap + to log something you did elsewhere.</p>}
    </div>
  )
}

function Row({ label, value, note }: { label: string; value: number | string; note?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3.5">
      <div>
        <p className="text-[15px]">{label}</p>
        {note && <div className="mt-0.5">{note}</div>}
      </div>
      <p className="text-[17px] font-semibold tracking-tight">{value}</p>
    </div>
  )
}

/* ------------------------------ attendance ------------------------------ */

function AttendanceTab({ r, cat, period, anchor }: { r: ReturnType<typeof useRecap>; cat: string; period: Period; anchor: string | null }) {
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
            <p className="text-[13px] font-medium text-sub">Attendance</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight">{a.pct === null ? 'None' : `${a.pct}%`}</p>
          </div>
          <Delta now={a.pct} before={r.prevAttendance.pct} unit="%" />
        </div>
        <div className="mt-4"><Bar pct={a.pct} tone="bg-success" /></div>
        <p className="mt-2 text-xs text-sub">Present divided by present plus absent. Not counted is left out.</p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {(['present', 'absent', 'not_counted'] as const).map((s) => (
            <div key={s} className="rounded-xl bg-muted py-2.5">
              <p className="text-[20px] font-semibold leading-none">{s === 'present' ? a.present : s === 'absent' ? a.absent : a.notCounted}</p>
              <p className="mt-1 text-[12px] text-sub">{ATTENDANCE_LABEL[s]}</p>
            </div>
          ))}
        </div>
      </Card>

      <Button variant="primary" icon={Plus} className="w-full" onClick={() => setEdit('new')}>Add attendance</Button>

      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-sub">No attendance recorded for this period.</p>
      ) : (
        <Card className="divide-y divide-line/60">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-3 px-4 py-3">
              <span className={cx('size-2.5 shrink-0 rounded-full', STATUS_TONE[row.status])} />
              <button className="tap min-w-0 flex-1 text-left" onClick={() => setEdit(row)}>
                <p className="truncate text-[15px] font-medium">{row.title}</p>
                <p className="truncate text-xs text-sub">{ATTENDANCE_KIND_LABEL[row.kind]} · {fmtDateShort(row.occurred_at, tz)}, {fmtTime(row.occurred_at, tz)}{row.category_id ? ` · ${categories.find((c) => c.id === row.category_id)?.name ?? ''}` : ''}</p>
              </button>
              <div className="flex gap-1">
                {(['present', 'absent', 'not_counted'] as const).map((s) => (
                  <button key={s} aria-label={`Mark ${ATTENDANCE_LABEL[s]}`} aria-pressed={row.status === s} onClick={() => actions.saveAttendance({ ...row, status: s })} className={cx('tap grid size-8 place-items-center rounded-full border text-[11px] font-semibold', row.status === s ? 'border-ink bg-ink text-bg' : 'border-line text-sub')}>
                    {s === 'present' ? 'P' : s === 'absent' ? 'A' : 'N'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}
      {edit && <AttendanceSheet key={edit === 'new' ? 'new' : edit.id} row={edit === 'new' ? null : edit} defaultCat={cat === 'all' ? null : cat} onClose={() => setEdit(null)} />}
    </div>
  )
}

function AttendanceSheet({ row, defaultCat, onClose }: { row: AttendanceRow | null; defaultCat: string | null; onClose: () => void }) {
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
        title={row ? 'Edit attendance' : 'Add attendance'}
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
          <div className="flex flex-wrap gap-1.5">
            <Chip active={category === null} onClick={() => setCategory(null)}>No category</Chip>
            {categories.map((c) => <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
          </div>
          <Field label="Description (optional)"><input value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} /></Field>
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
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search history" className={cx(inputCls, 'pl-10')} />
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar">
        <Chip active={type === 'all'} onClick={() => setType('all')}>All</Chip>
        {types.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{HISTORY_LABEL[t]}</Chip>)}
      </div>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-sub">{history.length === 0 ? 'Your activity will be recorded here as it happens.' : 'No matches.'}</p>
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
      title="Log something you did"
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
