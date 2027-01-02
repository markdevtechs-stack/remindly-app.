import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, Bell, Check, ExternalLink, Pencil, Pin, PinOff, Search, Sparkles, Trash2, Undo2, Ban } from 'lucide-react'
import { useActions, useApp, useNow, usePro, useTz, useUi, useUnified } from '../state/app'
import { Button, Confirm, Sheet, cx, inputCls } from './ui'
import { ProNote } from './ProNote'
import { KIND_ICON } from './EventRow'
import { addDays, dayKey, fmtDateShort, fmtTime, timeOfDay, zonedToUtc } from '../lib/time'
import { searchAll } from '../lib/search'
import { ASSISTANT_ENABLED } from '../lib/features'
import { ask } from '../lib/assistant'
import type { Answer } from '../lib/assistant'
import { KIND_LABEL } from '../types'
import type { Kind } from '../types'
import { PROVIDERS } from '../lib/providers'
import type { UnifiedEvent } from '../lib/dedupe'

export function Panels() {
  return (
    <>
      <ActionsSheet />
      <SearchSheet />
      {ASSISTANT_ENABLED && <AssistantSheet />}
    </>
  )
}

/* ---------------- quick actions for one item ---------------- */

function ActionsSheet() {
  const { panel, closePanel, openCreate, toast } = useUi()
  const id = panel?.type === 'actions' ? panel.id : null
  const ev = useApp((s) => (id ? s.events.find((e) => e.id === id) : undefined))
  const notif = useApp((s) => (id ? s.notifications.find((n) => n.event_id === id && n.status === 'active') : undefined))
  const actions = useActions()
  const tz = useTz()
  const [confirmDel, setConfirmDel] = useState(false)
  const open = panel?.type === 'actions' && !!ev

  const when = () => {
    const now = new Date()
    const today = dayKey(now, tz)
    const hour = new Date(Math.ceil((now.getTime() + 3600000) / 60000) * 60000)
    const out = [{ label: 'In 1 hour', at: hour }]
    if (timeOfDay(now, tz) < '19:30') out.push({ label: 'Tonight', at: zonedToUtc(today, '20:00', tz) })
    out.push({ label: 'Tomorrow 9 AM', at: zonedToUtc(addDays(today, 1), '09:00', tz) }, { label: 'Next week', at: zonedToUtc(addDays(today, 7), '09:00', tz) })
    return out
  }

  if (!ev) return <Sheet open={false} onClose={closePanel} title="Quick actions">{null}</Sheet>
  const personal = ev.provider === 'personal'
  const link = ev.source_url ?? ev.meeting_link
  const Icon = KIND_ICON[ev.kind]
  const done = (msg: string) => {
    toast(msg)
    closePanel()
  }

  const rowCls = 'tap flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[15px] hover:bg-muted'
  return (
    <>
      <Sheet open={open} onClose={closePanel} title="Quick actions">
        <div className="space-y-4 pt-1">
          <div className="flex items-center gap-3 px-1">
            <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: PROVIDERS[ev.provider].tile, color: PROVIDERS[ev.provider].tint }}>
              <Icon size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium">{ev.title}</p>
              <p className="text-[13px] text-sub">
                {fmtDateShort(ev.starts_at, tz)}, {fmtTime(ev.starts_at, tz)} · {KIND_LABEL[ev.kind]}
              </p>
            </div>
          </div>

          {personal && (
            <div>
              <p className="mb-1.5 px-1 text-xs font-medium text-sub">Reschedule</p>
              <div className="flex flex-wrap gap-1.5">
                {when().map((c) => (
                  <button
                    key={c.label}
                    onClick={() => {
                      actions.reschedule(ev.id, c.at.toISOString())
                      done(`Moved to ${c.label.toLowerCase()}`)
                    }}
                    className="tap rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] hover:bg-muted"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {notif && (
            <div>
              <p className="mb-1.5 px-1 text-xs font-medium text-sub">Snooze alert</p>
              <div className="flex gap-1.5">
                {[10, 60].map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      actions.setNotification(notif.id, 'snoozed', new Date(Date.now() + m * 60000).toISOString())
                      done(`Snoozed for ${m === 60 ? '1 hour' : `${m} minutes`}`)
                    }}
                    className="tap rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] hover:bg-muted"
                  >
                    {m === 60 ? '1 hour' : `${m} min`}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="divide-y divide-line/60 rounded-card border border-line">
            {personal && (
              <button
                className={rowCls}
                onClick={() => {
                  actions.setComplete(ev.id, !ev.completed_at)
                  done(ev.completed_at ? 'Marked as not done' : ev.recurrence ? 'Done — next one is set' : 'Marked as done')
                }}
              >
                {ev.completed_at ? <Undo2 size={18} /> : <Check size={18} />}
                {ev.completed_at ? 'Mark as not done' : 'Complete'}
              </button>
            )}
            <button
              className={rowCls}
              onClick={() => {
                actions.setPinned(ev.id, !ev.pinned)
                done(ev.pinned ? 'Unpinned' : 'Pinned')
              }}
            >
              {ev.pinned ? <PinOff size={18} /> : <Pin size={18} />}
              {ev.pinned ? 'Unpin' : 'Pin to overview'}
            </button>
            {link && (
              <a className={rowCls} href={link} target="_blank" rel="noreferrer" onClick={closePanel}>
                <ExternalLink size={18} />
                {ev.source_url ? `Open in ${PROVIDERS[ev.provider].name}` : 'Open meeting link'}
              </a>
            )}
            {personal && (
              <button
                className={rowCls}
                onClick={() => {
                  closePanel()
                  openCreate({ edit: ev })
                }}
              >
                <Pencil size={18} />
                Edit
              </button>
            )}
            {personal && (
              <button
                className={rowCls}
                onClick={() => {
                  actions.setCancelled(ev.id, true)
                  done('Cancelled. It stays in your history.')
                }}
              >
                <Ban size={18} />
                Cancel
              </button>
            )}
            {personal && (
              <button className={cx(rowCls, 'text-error')} onClick={() => setConfirmDel(true)}>
                <Trash2 size={18} />
                Delete
              </button>
            )}
          </div>
          {!personal && <p className="px-1 text-xs text-sub">This comes from {PROVIDERS[ev.provider].name}. Remindly only changes your own items; edit this one in its app.</p>}
        </div>
      </Sheet>
      <Confirm
        open={confirmDel}
        title="Delete this item?"
        body="It and its reminders will be removed from all your devices. This can't be undone."
        confirmLabel="Delete"
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => {
          actions.deleteEvent(ev.id)
          setConfirmDel(false)
          done('Deleted')
        }}
      />
    </>
  )
}

/* ---------------- universal search ---------------- */

const FILTERS: { value: Kind | 'update' | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'meeting', label: 'Meetings' },
  { value: 'appointment', label: 'Appointments' },
  { value: 'task', label: 'Tasks' },
  { value: 'deadline', label: 'Deadlines' },
  { value: 'reminder', label: 'Reminders' },
  { value: 'update', label: 'Updates' },
]

function SearchSheet() {
  const { panel, closePanel } = useUi()
  const open = panel?.type === 'search'
  const events = useUnified()
  const notifications = useApp((s) => s.notifications)
  const tz = useTz()
  const now = useNow(60000)
  const pro = usePro()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind | 'update' | 'all'>('all')

  const hits = useMemo(() => (open ? searchAll(events, notifications, q, now, { kind: pro ? kind : 'all' }).slice(0, 40) : []), [open, events, notifications, q, now, kind, pro])

  return (
    <Sheet open={open} onClose={closePanel} title="Search">
      <div className="space-y-3 pt-1">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sub" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Meetings, tasks, deadlines…" aria-label="Search everything" className={cx(inputCls, 'h-12 pl-10 text-[15px]')} />
        </div>

        {pro ? (
          <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
            {FILTERS.map((f) => (
              <button key={f.value} aria-pressed={kind === f.value} onClick={() => setKind(f.value)} className={cx('tap shrink-0 rounded-full border px-3 py-1 text-[13px]', kind === f.value ? 'border-ink bg-ink font-medium text-bg' : 'border-line text-sub hover:bg-muted')}>
                {f.label}
              </button>
            ))}
          </div>
        ) : (
          q.trim() === '' && <ProNote feature="Filtering search by type" onNavigate={closePanel} />
        )}

        {q.trim() === '' ? (
          <p className="px-1 text-sm text-sub">Search your meetings, appointments, tasks, deadlines, reminders and alerts. Past items are included.</p>
        ) : hits.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-sub">Nothing matches “{q.trim()}”.</p>
        ) : (
          <ul className="divide-y divide-line/60 rounded-card border border-line">
            {hits.map((h) => {
              const ev = h.type === 'event' ? h.ev : h.ev
              const Icon = h.type === 'event' ? KIND_ICON[h.ev.kind] : Bell
              const to = ev ? `/event/${ev.id}` : '/notifications'
              return (
                <li key={h.type === 'event' ? h.ev.id : h.n.id}>
                  <Link to={to} onClick={closePanel} className="tap flex items-center gap-3 px-3.5 py-3 hover:bg-muted/60">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sub">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate text-[15px] font-medium', h.type === 'event' && h.ev.completed_at && 'text-sub line-through')}>{h.type === 'event' ? h.ev.title : h.n.title}</span>
                      <span className="block truncate text-xs text-sub">
                        {h.type === 'event' ? `${fmtDateShort(h.ev.starts_at, tz)}, ${fmtTime(h.ev.starts_at, tz)} · ${KIND_LABEL[h.ev.kind]} · ${PROVIDERS[h.ev.provider].name}` : `Alert · ${h.n.body}`}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Sheet>
  )
}

/* ---------------- assistant ---------------- */

interface Turn {
  q: string
  a: Answer
  state?: 'done' | 'cancelled'
}
const SUGGEST = ['What do I have tomorrow?', 'Show my upcoming deadlines', 'What tasks are overdue?', 'Do I have any schedule conflicts?']

function AssistantSheet() {
  const { panel, closePanel, toast } = useUi()
  const open = panel?.type === 'assistant'
  const events = useUnified()
  const tz = useTz()
  const pro = usePro()
  const actions = useActions()
  const now = useNow(60000)
  const [text, setText] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])

  const send = (q: string) => {
    const t = q.trim()
    if (!t) return
    setTurns((cur) => [...cur, { q: t, a: ask(t, events, new Date(), tz, pro) }])
    setText('')
  }
  const resolve = (i: number, state: 'done' | 'cancelled') => setTurns((cur) => cur.map((t, j) => (j === i ? { ...t, state } : t)))

  return (
    <Sheet
      open={open}
      onClose={closePanel}
      title="Assistant"
      footer={
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
          className="flex gap-2"
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about your schedule" aria-label="Ask the assistant" className={cx(inputCls, 'h-12 flex-1 text-[15px]')} />
          <button type="submit" aria-label="Send" disabled={!text.trim()} className="tap grid size-12 shrink-0 place-items-center rounded-full bg-ink text-bg disabled:opacity-40">
            <ArrowUp size={18} />
          </button>
        </form>
      }
    >
      <div className="space-y-3 pt-1">
        {turns.length === 0 && (
          <>
            <p className="flex items-start gap-2 px-1 text-sm text-sub">
              <Sparkles size={16} className="mt-0.5 shrink-0 text-accent" />
              Answers come from your saved schedule, on this device. Nothing is guessed, and changes are only made after you confirm.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGEST.map((s) => (
                <button key={s} onClick={() => send(s)} className="tap rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] hover:bg-muted">
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-sm text-bg">{t.q}</p>
            <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-md bg-muted px-3.5 py-3 text-sm">
              <p>{t.a.text}</p>
              {t.a.items.length > 0 && <MiniList items={t.a.items.slice(0, 6)} onPick={closePanel} />}
              {t.a.proposal && !t.state && (
                <div className="space-y-2 rounded-xl border border-line bg-surface p-3">
                  <p className="text-[13px]">{t.a.proposal.summary}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="primary" onClick={() => {
                      const p = t.a.proposal!
                      if (actions.addReminderOffset(p.eventId, p.offset)) toast('Reminder added')
                      resolve(i, 'done')
                    }}>
                      Confirm
                    </Button>
                    <Button size="sm" onClick={() => resolve(i, 'cancelled')}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {t.state === 'done' && <p className="text-xs text-success">Done.</p>}
              {t.state === 'cancelled' && <p className="text-xs text-sub">Cancelled. Nothing was changed.</p>}
            </div>
          </div>
        ))}
        <span className="hidden">{now.getTime()}</span>
      </div>
    </Sheet>
  )
}

function MiniList({ items, onPick }: { items: UnifiedEvent[]; onPick: () => void }) {
  const tz = useTz()
  return (
    <ul className="divide-y divide-line/60 rounded-xl border border-line bg-surface">
      {items.map((e) => (
        <li key={e.id}>
          <Link to={`/event/${e.id}`} onClick={onPick} className="tap flex items-baseline justify-between gap-3 px-3 py-2 text-[13px]">
            <span className="truncate font-medium">{e.title}</span>
            <span className="shrink-0 text-xs text-sub">
              {fmtDateShort(e.starts_at, tz)}, {fmtTime(e.starts_at, tz)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
