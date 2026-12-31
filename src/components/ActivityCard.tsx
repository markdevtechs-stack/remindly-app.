import { useState } from 'react'
import { Archive, Bookmark, CalendarPlus, Check, ExternalLink, Eye, EyeOff, FileText, Undo2 } from 'lucide-react'
import type { ActivityRow, WorkStatus } from '../types'
import { ACTIVITY_LABEL } from '../types'
import { useActions, useApp, useTz, useUi } from '../state/app'
import { PROVIDERS, logoFor } from '../lib/providers'
import { fmtDateShort, fmtTime, relativeFromNow } from '../lib/time'
import { activityStatus, isTaskLike } from '../lib/work'
import { Badge, IconTile, cx } from './ui'

const CHANGE_TEXT = { rescheduled: 'Date changed', updated: 'Updated', cancelled: 'Cancelled', new: '' } as const
const STATUS_TEXT: Record<WorkStatus | 'overdue', string> = { new: 'New', not_started: 'Not started', in_progress: 'In progress', completed: 'Completed', overdue: 'Overdue' }
const STATUS_TONE = { new: 'accent', not_started: 'neutral', in_progress: 'warning', completed: 'success', overdue: 'error' } as const

/** One piece of work activity from a connected app: what it is, where it came from, and what you can do next. */
export function ActivityCard({ a, now }: { a: ActivityRow; now: Date }) {
  const actions = useActions()
  const { toast } = useUi()
  const tz = useTz()
  const prov = PROVIDERS[a.provider]
  const onSchedule = useApp((s) => s.events.some((e) => e.provider === a.provider && e.source_id === `activity:${a.source_id}` && !e.deleted_at))
  const [open, setOpen] = useState(false)
  const unread = !a.read_at
  const status = activityStatus(a, now)
  const dated = a.due_at ?? (a.type === 'meeting' ? a.occurred_at : null)
  const urgent = a.priority === 'high'
  const btn = 'tap grid size-9 shrink-0 place-items-center rounded-full text-sub hover:bg-muted hover:text-ink'

  return (
    <article className={cx('anim-fade rounded-card border bg-surface p-4 shadow-card', unread ? 'border-accent/30' : 'border-line')}>
      <div className="flex items-start gap-3">
        <IconTile icon={prov.icon} tint={prov.tint} tile={prov.tile} size={38} logo={logoFor(a.provider)} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs text-sub">
            <span className="truncate">
              {ACTIVITY_LABEL[a.type]} · {prov.name}
            </span>
            <span className="shrink-0">· {relativeFromNow(a.occurred_at, now) === 'now' ? 'just now' : relativeFromNow(a.occurred_at, now)}</span>
            {unread && <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
          </p>
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-0.5 block w-full text-left">
            <span className={cx('block text-[15px]', unread ? 'font-semibold' : 'font-medium', a.status === 'completed' && 'text-sub line-through')}>{a.title}</span>
            {a.description && <span className={cx('mt-0.5 block text-[13px] text-sub', !open && 'line-clamp-2')}>{a.description}</span>}
          </button>
          {a.context && <p className="mt-1 text-xs text-sub">{a.context}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {a.change !== 'new' && <Badge tone={a.change === 'cancelled' ? 'error' : 'warning'}>{CHANGE_TEXT[a.change]}</Badge>}
            {urgent && <Badge tone="error">Urgent</Badge>}
            {status && <Badge tone={STATUS_TONE[status]}>{STATUS_TEXT[status]}</Badge>}
            {dated && (
              <span className={cx('text-xs', status === 'overdue' ? 'text-error' : 'text-sub')}>
                {a.type === 'meeting' ? '' : 'Due '}
                {fmtDateShort(dated, tz)}, {fmtTime(dated, tz)}
              </span>
            )}
          </div>
        </div>
      </div>

      {a.type === 'file' && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-muted px-3 py-2.5 text-sm">
          <FileText size={16} className="shrink-0 text-sub" />
          <span className="min-w-0 flex-1 truncate">{a.file_name ?? 'File'}</span>
          {(a.file_url ?? a.source_url) && (
            <a href={(a.file_url ?? a.source_url)!} target="_blank" rel="noreferrer" onClick={() => actions.setActivityRead(a.id, true)} className="shrink-0 text-[13px] font-medium text-accent">
              Open in {prov.name.replace('Google ', '').replace('Microsoft ', '')}
            </a>
          )}
        </div>
      )}

      {isTaskLike(a) && (
        <div className="mt-3" role="group" aria-label="My progress">
          <p className="mb-1 text-[11px] font-medium text-sub">My progress</p>
          <div className="flex gap-1.5">
            {(['not_started', 'in_progress', 'completed'] as WorkStatus[]).map((s) => (
              <button
                key={s}
                aria-pressed={a.status === s}
                onClick={() => actions.setActivityStatus(a.id, s)}
                className={cx('tap whitespace-nowrap rounded-full border px-3 py-2 text-[13px]', a.status === s ? 'border-ink bg-ink font-medium text-bg' : 'border-line text-sub hover:bg-muted')}
              >
                {s === 'completed' ? 'Done' : STATUS_TEXT[s]}
              </button>
            ))}
          </div>
          {a.status !== 'completed' && <p className="mt-1 text-[11px] text-sub">Opening an item never marks it done. Turning work in happens in {prov.name}.</p>}
        </div>
      )}

      <div className="mt-3 flex items-center gap-1.5 border-t border-line pt-3">
        {a.source_url && (
          <a
            href={a.source_url}
            title={`Open in ${prov.name}`}
            aria-label={`Open in ${prov.name}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => actions.setActivityRead(a.id, true)}
            className="tap inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-medium text-bg hover:opacity-85"
          >
            <ExternalLink size={14} /> Open
          </a>
        )}
        {dated && a.change !== 'cancelled' && (
          <button
            disabled={onSchedule}
            title="Add its date to your schedule, with reminders"
            aria-label={onSchedule ? 'On schedule' : 'Add to schedule'}
            onClick={() => {
              actions.addActivityToSchedule(a.id)
              toast('Added to your schedule')
            }}
            className="tap inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-[13px] max-[400px]:w-9 max-[400px]:px-0 font-medium hover:bg-muted disabled:opacity-60"
          >
            {onSchedule ? <Check size={14} /> : <CalendarPlus size={14} />}
            <span className="max-[400px]:hidden">{onSchedule ? 'On schedule' : 'Schedule'}</span>
          </button>
        )}
        <span className="flex-1" />
        <button aria-label={unread ? 'Mark as read' : 'Mark as unread'} onClick={() => actions.setActivityRead(a.id, unread)} className={btn}>
          {unread ? <Eye size={17} /> : <EyeOff size={17} />}
        </button>
        <button aria-label={a.saved ? 'Unsave' : 'Save'} aria-pressed={a.saved} onClick={() => actions.setActivitySaved(a.id, !a.saved)} className={cx(btn, a.saved && 'text-accent')}>
          <Bookmark size={17} fill={a.saved ? 'currentColor' : 'none'} />
        </button>
        <button aria-label={a.archived_at ? 'Restore' : 'Archive'} onClick={() => actions.setActivityArchived(a.id, !a.archived_at)} className={btn}>
          {a.archived_at ? <Undo2 size={17} /> : <Archive size={17} />}
        </button>
      </div>
    </article>
  )
}
