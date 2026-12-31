import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Bell, CalendarPlus, CheckCircle2, Clock, ExternalLink, MapPin, MoreHorizontal, Pencil, Pin, PinOff, StickyNote, Trash2, Video } from 'lucide-react'
import { useActions, useApp, useNow, useReminderMap, useTz, useUi } from '../state/app'
import { Badge, Button, Card, CircleBtn, Confirm, Disclosure, EmptyState, PageHeader, cx, inputCls } from '../components/ui'
import { KIND_ICON } from '../components/EventRow'
import { PROVIDERS } from '../lib/providers'
import { addDays, dayKey, fmtFullDate, fmtTime, offsetLabel, zonedToUtc } from '../lib/time'
import { offsetsFor } from '../lib/reminders'
import { statusLabel } from '../lib/select'
import { KIND_LABEL } from '../types'
import { RECURRENCE_LABEL } from '../lib/recurrence'

export default function EventDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const now = useNow()
  const tz = useTz()
  const actions = useActions()
  const { openCreate, openActions, toast } = useUi()
  const ev = useApp((s) => s.events.find((e) => e.id === id))
  const prefs = useApp((s) => s.prefs)
  const hydrated = useApp((s) => s.hydrated)
  const notifs = useApp((s) => s.notifications)
  const remMap = useReminderMap()
  const [confirmDel, setConfirmDel] = useState(false)
  const [notes, setNotes] = useState<string | null>(null)
  const [openSec, setOpenSec] = useState<'rem' | 'notes' | null>(null)

  if (!ev || ev.deleted_at) {
    return (
      <div className="space-y-4">
        <PageHeader title="Details" left={<BackBtn />} />
        <Card>
          <EmptyState icon={Clock} title={hydrated ? 'This event is no longer available' : 'Loading…'} body={hydrated ? 'It may have been deleted or changed in its source application.' : undefined} action={<Button onClick={() => nav('/schedule')}>Back to schedule</Button>} />
        </Card>
      </div>
    )
  }

  const Icon = KIND_ICON[ev.kind]
  const prov = PROVIDERS[ev.provider]
  const personal = ev.provider === 'personal'
  const label = statusLabel(ev, now, tz)
  const offsets = offsetsFor(ev, prefs)
  const reminders = remMap.get(ev.id) ?? []
  const activeNotif = notifs.find((n) => n.event_id === ev.id && n.status === 'active')
  const savedNotes = ev.notes ?? ''
  const notesValue = notes ?? savedNotes

  const saveNotes = () => {
    if (notes === null || notes === savedNotes) return
    actions.saveEvent({ ...ev, notes: notes.trim() || null })
    toast('Notes saved')
  }

  const followUp = () => {
    const tomorrow = zonedToUtc(addDays(dayKey(now, tz), 1), '09:00', tz)
    openCreate({ prefill: { title: `Follow up: ${ev.title}`, kind: 'reminder', starts_at: tomorrow.toISOString() } })
  }

  const snooze = (mins: number) => {
    if (!activeNotif) return
    actions.setNotification(activeNotif.id, 'snoozed', new Date(Date.now() + mins * 60000).toISOString())
    toast(`Snoozed for ${mins >= 60 ? `${mins / 60} hour` : `${mins} minutes`}`)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Details" left={<BackBtn />} />
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[13px]" style={{ background: prov.tile, color: prov.tint }}>
            <Icon size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{KIND_LABEL[ev.kind]}</Badge>
              {label && <Badge tone={label.tone}>{label.text}</Badge>}
              {ev.important && <Badge tone="warning">Important</Badge>}
            </div>
            <h1 className={cx('mt-2 text-xl font-semibold tracking-tight', ev.completed_at && 'text-sub line-through')}>{ev.title}</h1>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <Item label="Date">{fmtFullDate(ev.starts_at, tz)}</Item>
          <Item label="Time">{ev.ends_at ? `${fmtTime(ev.starts_at, tz)} – ${fmtTime(ev.ends_at, tz)}` : fmtTime(ev.starts_at, tz)}</Item>
          <Item label="Source">{prov.name}</Item>
          {ev.recurrence && <Item label="Repeats">{RECURRENCE_LABEL[ev.recurrence]}</Item>}
          {ev.location && (
            <Item label="Location">
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} className="text-sub" />
                {ev.location}
              </span>
            </Item>
          )}
          {ev.meeting_link && (
            <Item label="Meeting link">
              <a href={ev.meeting_link} target="_blank" rel="noreferrer" className="break-all text-accent">
                {ev.meeting_link}
              </a>
            </Item>
          )}
          {ev.description && (
            <div className="col-span-2">
              <Item label="Description">{ev.description}</Item>
            </div>
          )}
        </dl>
      </Card>

      <Disclosure
        icon={Bell}
        title="Reminders"
        summary={offsets.length === 0 ? 'None' : offsets.map((o) => offsetLabel(o)).join(' · ')}
        open={openSec === 'rem'}
        onToggle={() => setOpenSec(openSec === 'rem' ? null : 'rem')}
      >
        {offsets.length === 0 ? (
          <p className="text-sm text-sub">No reminder is set for this event.</p>
        ) : (
          <ul className="space-y-1.5">
            {offsets.map((o) => {
              const r = reminders.find((x) => x.offset_min === o)
              return (
                <li key={o} className="flex items-center justify-between text-sm">
                  <span>{offsetLabel(o)}</span>
                  <span className="text-xs text-sub">{ev.completed_at ? 'Cancelled' : r ? (r.status === 'delivered' ? 'Sent' : `Scheduled · ${fmtTime(r.fire_at, tz)}`) : 'Time already passed'}</span>
                </li>
              )
            })}
          </ul>
        )}
        {personal && !ev.completed_at && (
          <Button size="sm" className="mt-3" icon={Pencil} onClick={() => openCreate({ edit: ev })}>
            Change reminders
          </Button>
        )}
        {activeNotif && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="mr-1 text-xs text-sub">Snooze alert</span>
            {[10, 30, 60].map((m) => (
              <Button key={m} size="sm" onClick={() => snooze(m)}>
                {m >= 60 ? '1 hour' : `${m} min`}
              </Button>
            ))}
          </div>
        )}
      </Disclosure>

      <Disclosure icon={StickyNote} title="Notes" summary={savedNotes ? savedNotes : 'Add a note'} open={openSec === 'notes'} onToggle={() => setOpenSec(openSec === 'notes' ? null : 'notes')}>
        <textarea value={notesValue} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} rows={3} placeholder="Add notes" aria-label="Notes" className={cx(inputCls, '!h-auto !rounded-2xl py-2.5')} />
      </Disclosure>

      <div className="flex flex-wrap gap-2">
        {ev.meeting_link && (
          <a href={ev.meeting_link} target="_blank" rel="noreferrer">
            <Button variant="primary" icon={Video}>
              Join meeting
            </Button>
          </a>
        )}
        {personal && (
          <Button variant={ev.meeting_link ? 'secondary' : 'primary'} icon={CheckCircle2} onClick={() => actions.setComplete(ev.id, !ev.completed_at)}>
            {ev.completed_at ? 'Mark as not done' : 'Mark complete'}
          </Button>
        )}
        <Button icon={ev.pinned ? PinOff : Pin} onClick={() => actions.setPinned(ev.id, !ev.pinned)}>
          {ev.pinned ? 'Unpin' : 'Pin'}
        </Button>
        <Button icon={MoreHorizontal} onClick={() => openActions(ev.id)}>
          {personal ? 'Reschedule' : 'More'}
        </Button>
        <Button icon={CalendarPlus} onClick={followUp}>
          Create follow-up
        </Button>
        {ev.source_url && (
          <a href={ev.source_url} target="_blank" rel="noreferrer">
            <Button icon={ExternalLink}>View original</Button>
          </a>
        )}
        {personal && (
          <>
            <Button icon={Pencil} onClick={() => openCreate({ edit: ev })}>
              Edit
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirmDel(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
      {!personal && <p className="text-xs text-sub">This event comes from {prov.name}. Changes to it are only made with your permission and confirmation.</p>}

      <Confirm
        open={confirmDel}
        title="Delete this item?"
        body="It and its reminders will be removed from all your devices. This can't be undone."
        confirmLabel="Delete"
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => {
          actions.deleteEvent(ev.id)
          toast('Deleted')
          nav(-1)
        }}
      />
    </div>
  )
}

function BackBtn() {
  const nav = useNavigate()
  return (
    <CircleBtn aria-label="Back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}>
      <ChevronLeft size={22} strokeWidth={1.8} />
    </CircleBtn>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-sub">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  )
}

