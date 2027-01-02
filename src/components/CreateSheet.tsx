import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import type { Kind, Recurrence } from '../types'
import { RECURRENCE_LABEL } from '../lib/recurrence'
import { KIND_LABEL } from '../types'
import { useActions, useApp, usePro, useTz, useUi } from '../state/app'
import { parseQuick } from '../lib/parser'
import { offsetsFor } from '../lib/reminders'
import { addDays, dayKey, fmtDayKey, fmtTimeKey, OFFSET_CHOICES, offsetLabel, timeOfDay, zonedToUtc } from '../lib/time'
import { Button, Expand, Field, Sheet, Switch, cx, inputCls } from './ui'

const KINDS: Kind[] = ['reminder', 'appointment', 'task', 'deadline', 'meeting']
const CHOICES = [...OFFSET_CHOICES].reverse()

interface Form {
  quick: string
  title: string
  kind: Kind
  dateKey: string
  time: string
  endTime: string
  offsets: number[] | null
  location: string
  notes: string
  important: boolean
  recurrence: Recurrence | null
  categoryId: string | null
}

export function CreateSheet() {
  const { create, closeCreate, toast } = useUi()
  return <Inner key={create.open ? JSON.stringify(create.opts.edit?.id ?? create.opts.prefill ?? 'new') : 'closed'} open={create.open} onClose={closeCreate} toast={toast} />
}

function Inner({ open, onClose, toast }: { open: boolean; onClose: () => void; toast: (m: string, k?: 'ok' | 'error') => void }) {
  const { create } = useUi()
  const { edit, prefill } = create.opts
  const tz = useTz()
  const prefs = useApp((s) => s.prefs)
  const actions = useActions()
  const proPlan = usePro()
  const categories = useApp((s) => s.categories).filter((c) => !c.archived_at && proPlan)
  const inputRef = useRef<HTMLInputElement>(null)

  const init = useMemo<Form>(() => {
    const src = edit ?? prefill
    const tomorrow = zonedToUtc(dayKey(new Date(Date.now() + 86400000), tz), '09:00', tz)
    const start = src?.starts_at ? new Date(src.starts_at) : tomorrow
    return {
      quick: prefill?.quick ?? '',
      title: src?.title ?? '',
      kind: (src?.kind as Kind) ?? 'reminder',
      dateKey: dayKey(start, tz),
      time: timeOfDay(start, tz),
      endTime: src?.ends_at ? timeOfDay(src.ends_at, tz) : '',
      offsets: src?.reminder_offsets ?? null,
      location: src?.location ?? '',
      notes: src?.notes ?? '',
      important: src?.important ?? false,
      recurrence: (src?.recurrence as Recurrence | null | undefined) ?? null,
      categoryId: (src as { category_id?: string | null } | undefined)?.category_id ?? null,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [f, setF] = useState<Form>(init)
  const [manual, setManual] = useState<Set<string>>(new Set(edit || prefill?.title || prefill?.starts_at ? ['title', 'kind', 'dateKey', 'time'] : []))
  const [parsedFlags, setParsedFlags] = useState({ ambiguousTime: false, ambiguousDate: false, timeDefaulted: false, unresolved: false })
  const [expanded, setExpanded] = useState(false)

  const set = <K extends keyof Form>(k: K, v: Form[K], isManual = true) => {
    setF((p) => ({ ...p, [k]: v }))
    if (isManual) setManual((m) => new Set(m).add(k))
  }
  const setWhen = (dateKey: string, time: string) => {
    setF((p) => ({ ...p, dateKey, time }))
    setManual((m) => new Set(m).add('dateKey').add('time'))
  }

  // natural language -> fields
  useEffect(() => {
    if (edit) return
    if (!f.quick.trim()) {
      setParsedFlags({ ambiguousTime: false, ambiguousDate: false, timeDefaulted: false, unresolved: false })
      return
    }
    const p = parseQuick(f.quick, new Date(), tz)
    setF((cur) => ({
      ...cur,
      title: manual.has('title') ? cur.title : p.title,
      kind: manual.has('kind') ? cur.kind : p.kind,
      dateKey: manual.has('dateKey') || !p.dateKey ? cur.dateKey : p.dateKey,
      time: manual.has('time') || !p.time ? cur.time : p.time,
      recurrence: manual.has('recurrence') ? cur.recurrence : p.recurrence,
    }))
    setParsedFlags({ ambiguousTime: p.ambiguousTime, ambiguousDate: p.ambiguousDate, timeDefaulted: p.timeDefaulted, unresolved: !p.dateKey && !p.time })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.quick, tz])

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 60)
  }, [open])

  const startsAt = f.dateKey && f.time ? zonedToUtc(f.dateKey, f.time, tz) : null
  const endsAt = startsAt && f.endTime ? zonedToUtc(f.dateKey, f.endTime, tz) : null
  const endBeforeStart = !!(startsAt && endsAt && endsAt <= startsAt)
  const inPast = !!startsAt && !edit && startsAt.getTime() < Date.now() - 60000
  const valid = f.title.trim().length > 0 && !!startsAt && !endBeforeStart && !inPast
  const effective = offsetsFor({ kind: f.kind, important: f.important, reminder_offsets: f.offsets }, prefs)

  const typed = !edit && f.quick.trim().length > 0
  const ambT = typed && parsedFlags.ambiguousTime && !manual.has('time')
  const ambD = typed && parsedFlags.ambiguousDate && !manual.has('dateKey')
  const needsCheck = ambT || ambD
  const unresolved = typed && parsedFlags.unresolved && !manual.has('dateKey') && !manual.has('time')

  const toggleOffset = (o: number) => {
    const cur = new Set(effective)
    if (cur.has(o)) cur.delete(o)
    else cur.add(o)
    set('offsets', [...cur].sort((a, b) => b - a))
  }

  const save = () => {
    if (!valid || !startsAt) return
    actions.saveEvent({
      id: edit?.id,
      title: f.title.trim(),
      kind: f.kind,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
      location: f.location.trim() || null,
      notes: f.notes.trim() || null,
      important: f.important,
      recurrence: f.recurrence,
      category_id: f.categoryId,
      reminder_offsets: f.offsets,
      completed_at: edit && edit.starts_at !== startsAt.toISOString() ? null : edit?.completed_at ?? null,
    })
    toast(edit ? 'Changes saved' : `${KIND_LABEL[f.kind]} saved`)
    onClose()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (valid && !needsCheck && !unresolved) save()
    else setExpanded(true) // something needs a look: reveal the details instead of guessing
  }

  const quickChips = () => {
    const now = new Date()
    const today = dayKey(now, tz)
    const hour = new Date(Math.ceil((now.getTime() + 3600000) / 60000) * 60000)
    const out: { label: string; key: string; time: string }[] = [{ label: 'In 1 hour', key: dayKey(hour, tz), time: timeOfDay(hour, tz) }]
    if (timeOfDay(now, tz) < '19:30') out.push({ label: 'Tonight', key: today, time: '20:00' })
    out.push({ label: 'Tomorrow', key: addDays(today, 1), time: '09:00' }, { label: 'Next week', key: addDays(today, 7), time: '09:00' })
    return out
  }

  const summaryWhen = startsAt ? `${fmtDayKey(f.dateKey, { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtTimeKey(f.time)}` : 'Pick a time'
  const summaryRem = effective.length ? offsetLabel(effective[0]).replace(' before', '') + (effective.length > 1 ? ` +${effective.length - 1}` : '') : 'No reminder'

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={edit ? 'Edit' : 'New'}
      footer={
        <Button variant="primary" className="h-12 w-full text-[15px]" disabled={!valid} onClick={save}>
          {edit ? 'Save changes' : needsCheck ? 'Looks right — save' : 'Save'}
        </Button>
      }
    >
      <div className="space-y-3 pt-1">
        {/* 1. one input */}
        <div className="relative">
          <input
            ref={inputRef}
            value={edit ? f.title : f.quick}
            onChange={(e) => (edit ? set('title', e.target.value) : set('quick', e.target.value, false))}
            onKeyDown={onKey}
            placeholder={edit ? 'Title' : 'What should I remind you about?'}
            aria-label={edit ? 'Title' : 'Quick add'}
            className={cx(inputCls, 'h-12 text-[15px]')}
          />
        </div>

        {/* 2. one-tap times */}
        <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
          {quickChips().map((c) => {
            const on = f.dateKey === c.key && f.time === c.time
            return (
              <button key={c.label} onClick={() => setWhen(c.key, c.time)} className={cx('tap shrink-0 rounded-full border px-3.5 py-1.5 text-[13px]', on ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
                {c.label}
              </button>
            )
          })}
        </div>

        {/* 3. summary card — tap to open every option */}
        <div className="rounded-card border border-line bg-surface">
          <button onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="tap flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <span className="min-w-0 flex-1">
              <span className={cx('block truncate text-[15px] font-medium', !f.title && 'text-sub')}>{f.title || 'Untitled'}</span>
              <span className="block truncate text-[13px] text-sub">
                {summaryWhen} · {KIND_LABEL[f.kind]} · {summaryRem}{f.recurrence ? ` · ${RECURRENCE_LABEL[f.recurrence]}` : ''}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-[13px] text-sub">
              {expanded ? 'Less' : 'Details'}
              <ChevronDown size={16} className={cx('transition-transform duration-300', expanded && 'rotate-180')} />
            </span>
          </button>

          <Expand open={expanded}>
            <div className="space-y-4 border-t border-line px-4 pb-4 pt-4">
              <div className="flex flex-wrap gap-1.5">
                {KINDS.map((k) => (
                  <button key={k} onClick={() => set('kind', k)} className={cx('tap rounded-full border px-3 py-1 text-[13px] font-medium', f.kind === k ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
                    {KIND_LABEL[k]}
                  </button>
                ))}
              </div>
              {categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => (
                    <button key={c.id} onClick={() => set('categoryId', f.categoryId === c.id ? null : c.id)} className={cx('tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium', f.categoryId === c.id ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
                      <span className="size-2 rounded-full" style={{ background: c.color }} />
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
              {!edit && (
                <Field label="Title">
                  <input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="What do you need to remember?" className={inputCls} />
                </Field>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <Field label="Date">
                  <input type="date" value={f.dateKey} onChange={(e) => set('dateKey', e.target.value)} className={inputCls} />
                </Field>
                <Field label={f.kind === 'meeting' || f.kind === 'appointment' ? 'Starts' : 'Time'}>
                  <input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} className={inputCls} />
                </Field>
              </div>
              <div>
                <span className="mb-1.5 block text-xs font-medium text-sub">Repeat</span>
                <div className="flex flex-wrap gap-1.5">
                  {([null, 'daily', 'weekdays', 'weekly', 'monthly'] as (Recurrence | null)[]).map((r) => (
                    <button key={r ?? 'never'} aria-pressed={f.recurrence === r} onClick={() => set('recurrence', r)} className={cx('tap rounded-full border px-3 py-1 text-[13px]', f.recurrence === r ? 'border-ink bg-ink font-medium text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
                      {r ? { daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly' }[r] : 'Never'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-xs font-medium text-sub">Remind me</span>
                <div className="flex flex-wrap gap-1.5">
                  {CHOICES.map((o) => (
                    <button key={o} aria-pressed={effective.includes(o)} onClick={() => toggleOffset(o)} className={cx('tap rounded-full border px-3 py-1 text-[13px]', effective.includes(o) ? 'border-ink bg-ink font-medium text-bg' : 'border-line bg-surface text-sub hover:bg-muted')}>
                      {o === 0 ? 'Starts now' : offsetLabel(o).replace(' before', '')}
                    </button>
                  ))}
                </div>
                {effective.length === 0 && <p className="mt-1.5 text-xs text-sub">No reminder will be sent.</p>}
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-muted px-4 py-3">
                <div>
                  <p className="text-sm font-medium">Important</p>
                  <p className="text-xs text-sub">Remind {offsetsFor({ kind: f.kind, important: true, reminder_offsets: null }, prefs).map((o) => offsetLabel(o).replace(' before', '')).join(' and ')} before</p>
                </div>
                <Switch checked={f.important} onChange={(v) => set('important', v)} label="Important" />
              </div>
              <Field label="End time (optional)">
                <input type="time" value={f.endTime} onChange={(e) => set('endTime', e.target.value)} className={inputCls} />
              </Field>
              <Field label="Location">
                <input value={f.location} onChange={(e) => set('location', e.target.value)} className={inputCls} />
              </Field>
              <Field label="Notes">
                <textarea value={f.notes} onChange={(e) => set('notes', e.target.value)} rows={3} className={cx(inputCls, '!h-auto !rounded-2xl py-2.5')} />
              </Field>
            </div>
          </Expand>
        </div>

        {/* only speak up when something needs attention */}
        {needsCheck && <Notice>{ambT ? `We read the time as ${fmtTimeKey(f.time)} — please check.` : 'No date found — we picked a day. Please check it.'}</Notice>}
        {!needsCheck && typed && parsedFlags.timeDefaulted && !manual.has('time') && <p className="px-1 text-xs text-sub">No time given — using {fmtTimeKey(f.time)}.</p>}
        {unresolved && <Notice>Add a date and time — tap a chip above, or open Details.</Notice>}
        {inPast && <Notice tone="error">That time has already passed.</Notice>}
        {endBeforeStart && <Notice tone="error">End time must be after the start time.</Notice>}
      </div>
    </Sheet>
  )
}

function Notice({ children, tone = 'warning' }: { children: React.ReactNode; tone?: 'warning' | 'error' }) {
  return (
    <div className={cx('anim-fade flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[13px]', tone === 'error' ? 'bg-error/10 text-error' : 'bg-warning/15')}>
      <AlertTriangle size={15} className={cx('mt-0.5 shrink-0', tone === 'error' ? '' : 'text-warning')} />
      <span>{children}</span>
    </div>
  )
}
