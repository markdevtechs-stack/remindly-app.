import { memo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BellOff, CalendarClock, CheckCircle2, Circle, ClipboardCheck, Flag, MoreHorizontal, Pin, Repeat, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Kind, ReminderRow } from '../types'
import type { UnifiedEvent } from '../lib/dedupe'
import { PROVIDERS } from '../lib/providers'
import { fmtDateShort, fmtTime, offsetLabel } from '../lib/time'
import { statusLabel } from '../lib/select'
import { RECURRENCE_LABEL } from '../lib/recurrence'
import { Badge, cx } from './ui'

export const KIND_ICON: Record<Kind, LucideIcon> = {
  meeting: Users,
  appointment: CalendarClock,
  deadline: Flag,
  reminder: Bell,
  task: ClipboardCheck,
}

export function reminderSummary(rs: ReminderRow[] | undefined, completed: boolean): string {
  if (completed) return 'Done'
  const live = (rs ?? []).filter((r) => r.status === 'scheduled')
  if (live.length === 0) return (rs ?? []).some((r) => r.status === 'delivered') ? 'Reminded' : 'No reminder'
  const next = live.sort((a, b) => a.fire_at.localeCompare(b.fire_at))[0]
  return `Reminder · ${offsetLabel(next.offset_min).toLowerCase()}`
}

interface Props {
  ev: UnifiedEvent
  now: Date
  tz: string
  reminders: ReminderRow[] | undefined
  highlight?: boolean
  showDate?: boolean
  onToggle?: (id: string, done: boolean) => void
  onMore?: (id: string) => void
}

export const EventRowItem = memo(function EventRowItem({ ev, now, tz, reminders, highlight, showDate, onToggle, onMore }: Props) {
  const Icon = KIND_ICON[ev.kind]
  const prov = PROVIDERS[ev.provider]
  const label = statusLabel(ev, now, tz)
  const [phase, setPhase] = useState<'idle' | 'check' | 'leave'>('idle')
  const done = !!ev.completed_at || phase !== 'idle'
  const time = ev.ends_at ? `${fmtTime(ev.starts_at, tz)} – ${fmtTime(ev.ends_at, tz)}` : fmtTime(ev.starts_at, tz)
  const rs = reminderSummary(reminders, done)
  const canToggle = ev.provider === 'personal' && !!onToggle
  const toggle = () => {
    if (!onToggle) return
    if (ev.completed_at || phase !== 'idle') return onToggle(ev.id, false)
    // play the celebration first, then let the row glide out, then save
    setPhase('check')
    navigator.vibrate?.(12)
    window.setTimeout(() => setPhase('leave'), 560)
    window.setTimeout(() => {
      onToggle(ev.id, true)
      setPhase('idle')
    }, 880)
  }
  return (
    <div className={cx('grid min-w-0 transition-[grid-template-rows,opacity] duration-300 ease-out', phase === 'leave' ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]')}>
    <div className={cx('min-h-0', phase === 'leave' && 'overflow-hidden')}>
    <div
      className={cx(
        'tap lift group flex items-center gap-3 rounded-card border border-line bg-surface shadow-card p-4 hover:bg-muted/70',
        highlight && 'ring-1 ring-accent/30 bg-accent-soft hover:bg-accent-soft',
      )}
    >
      {canToggle ? (
        <button
          aria-label={done ? 'Mark as not done' : 'Mark as done'}
          onClick={toggle}
          className={cx('tap relative grid size-10 shrink-0 place-items-center rounded-full', done ? 'text-success' : 'text-sub hover:text-accent')}
        >
          {phase === 'check' || phase === 'leave' ? (
            <>
              <span aria-hidden className="done-burst absolute size-6 rounded-full border-2 border-success" />
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="done-fill">
                <circle cx="12" cy="12" r="10" fill="currentColor" />
                <path d="M7.5 12.5l3 3 6-6.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="done-tick" />
              </svg>
            </>
          ) : done ? (
            <CheckCircle2 size={22} />
          ) : (
            <Circle size={22} strokeWidth={1.6} />
          )}
        </button>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: prov.tile, color: prov.tint }}>
          <Icon size={17} />
        </span>
      )}
      <Link to={`/event/${ev.id}`} className="min-w-0 flex-1 outline-offset-4">
        <div className="flex items-center gap-2">
          <p className={cx('truncate text-[15px] font-medium', done && 'text-sub', ev.completed_at ? 'line-through' : done && 'strike-in')}>{ev.title}</p>
          {ev.important && !done && <span className="size-1.5 shrink-0 rounded-full bg-warning" title="Important" />}
          {ev.pinned && <Pin size={12} className="shrink-0 text-accent" aria-label="Pinned" />}
        </div>
        <p className="mt-0.5 truncate text-[13px] text-sub">
          {showDate ? `${fmtDateShort(ev.starts_at, tz)} · ` : ''}
          {time} · {prov.name}
          {ev.alsoIn.length > 0 && ` + ${ev.alsoIn.map((p) => PROVIDERS[p].name.replace('Microsoft ', '')).join(', ')}`}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sub">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            {rs === 'No reminder' ? <BellOff size={12} /> : <Bell size={12} />}
            {rs}
          </span>
          {ev.recurrence && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Repeat size={12} /> {RECURRENCE_LABEL[ev.recurrence]}
            </span>
          )}
        </p>
      </Link>
      {label && <Badge tone={label.tone}>{label.text}</Badge>}
      {onMore && (
        <button aria-label={`Actions for ${ev.title}`} onClick={() => onMore(ev.id)} className="tap -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-sub hover:bg-muted hover:text-ink">
          <MoreHorizontal size={18} />
        </button>
      )}
    </div>
    </div>
    </div>
  )
})
