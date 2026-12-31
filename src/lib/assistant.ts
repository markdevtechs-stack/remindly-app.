import type { UnifiedEvent } from './dedupe'
import { findConflicts } from './conflicts'
import { buildOverview } from './overview'
import { addDays, dayKey, fmtDayKey, fmtTime, weekdayOfKey } from './time'
import { endMs, isOverdue, startMs } from './select'

export interface Proposal {
  kind: 'add_reminder_offset'
  eventId: string
  offset: number
  summary: string
}
export interface Answer {
  text: string
  items: UnifiedEvent[]
  /** a change the assistant would make: it only happens after the user confirms */
  proposal?: Proposal
}

const DAYNAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

const label = (e: UnifiedEvent, tz: string) => `${e.title} (${fmtTime(e.starts_at, tz)})`

/** Answers only from the events passed in. It never invents items. */
export const PRO_ONLY = 'That one is part of Remindly Pro. You can turn it on in Settings.'

export function ask(question: string, events: UnifiedEvent[], now: Date, tz: string, pro = false): Answer {
  const q = question.toLowerCase().trim()
  const today = dayKey(now, tz)
  const live = events.filter((e) => !e.completed_at)
  const upcoming = live.filter((e) => endMs(e) >= now.getTime()).sort((a, b) => startMs(a) - startMs(b))

  // reminder request: "remind me 30 minutes before my meeting"
  const rem = q.match(/remind me\s+(\d+|an?|half an)\s*(minute|min|hour|hr|day)s?\s+before\s+(?:my|the|that|next)?\s*(.+)/)
  if (rem) {
    const n = /^\d+$/.test(rem[1]) ? +rem[1] : rem[1].startsWith('half') ? 0.5 : 1
    const unit = rem[2]
    const offset = Math.round(n * (unit.startsWith('min') ? 1 : unit.startsWith('h') ? 60 : 1440))
    const target = rem[3].replace(/[?.!]+$/, '').replace(/^next\s+/, '').trim()
    const pool = upcoming
    const byKind = pool.find((e) => e.kind === target || e.kind + 's' === target)
    const byTitle = pool.find((e) => target.length > 1 && e.title.toLowerCase().includes(target))
    const ev = byKind ?? byTitle
    if (!ev) return { text: `I couldn't find an upcoming "${target}" in your schedule, so I haven't set anything.`, items: [] }
    return {
      text: `I found “${ev.title}” on ${fmtDayKey(dayKey(ev.starts_at, tz), { weekday: 'long', month: 'short', day: 'numeric' })} at ${fmtTime(ev.starts_at, tz)}. Add a reminder ${n === 0.5 ? '30 minutes' : `${rem[1]} ${rem[2]}${n === 1 ? '' : 's'}`} before it?`,
      items: [ev],
      proposal: { kind: 'add_reminder_offset', eventId: ev.id, offset, summary: `Remind me ${offset >= 1440 ? `${offset / 1440} day(s)` : offset >= 60 && offset % 60 === 0 ? `${offset / 60} hour(s)` : `${offset} minutes`} before “${ev.title}”` },
    }
  }

  if (/brief|summary|summarize|my day|overview/.test(q)) {
    if (!pro) return { text: PRO_ONLY, items: [] }
    const o = buildOverview(events, now, tz, 5)
    const c = findConflicts(events, now, tz)
    const parts: string[] = []
    if (o.next) parts.push(`Next up: ${label(o.next, tz)}.`)
    if (o.attention.length) parts.push(`${o.attention.length} thing${o.attention.length === 1 ? '' : 's'} need attention.`)
    if (c.length) parts.push(`${c.length} schedule conflict${c.length === 1 ? '' : 's'}.`)
    return { text: parts.length ? `${o.todayCount} item${o.todayCount === 1 ? '' : 's'} today. ${parts.join(' ')}` : 'Your schedule is clear.', items: [...(o.next ? [o.next] : []), ...o.attention.map((a) => a.ev)] }
  }

  if (/conflict|overlap|clash|double.?book/.test(q)) {
    if (!pro) return { text: PRO_ONLY, items: [] }
    const c = findConflicts(events, now, tz)
    if (c.length === 0) return { text: 'No overlapping meetings or appointments in your upcoming schedule.', items: [] }
    return {
      text: `${c.length} conflict${c.length === 1 ? '' : 's'}: ` + c.slice(0, 3).map((x) => `“${x.a.title}” overlaps “${x.b.title}” by ${x.overlapMin} min`).join('; ') + '.',
      items: [...new Map(c.flatMap((x) => [x.a, x.b]).map((e) => [e.id, e])).values()],
    }
  }

  if (/overdue|late|missed|behind/.test(q)) {
    const o = live.filter((e) => isOverdue(e, now))
    return { text: o.length ? `${o.length} overdue item${o.length === 1 ? '' : 's'}.` : 'Nothing is overdue.', items: o }
  }

  if (/deadline|due/.test(q)) {
    const d = upcoming.filter((e) => e.kind === 'deadline')
    return { text: d.length ? `${d.length} upcoming deadline${d.length === 1 ? '' : 's'}.` : 'You have no upcoming deadlines.', items: d }
  }

  if (/\btask|to.?do|todo/.test(q)) {
    const t = live.filter((e) => e.kind === 'task' && (isOverdue(e, now) || endMs(e) >= now.getTime()))
    return { text: t.length ? `${t.length} open task${t.length === 1 ? '' : 's'}.` : 'No open tasks.', items: t }
  }

  // a day: today / tomorrow / weekday name
  let key: string | null = null
  let word = ''
  if (/\btoday\b|\btonight\b/.test(q)) (key = today), (word = 'today')
  else if (/\btomorrow\b|\btmrw\b/.test(q)) (key = addDays(today, 1)), (word = 'tomorrow')
  else {
    const i = DAYNAMES.findIndex((d) => q.includes(d))
    if (i >= 0) {
      let diff = (i - weekdayOfKey(today) + 7) % 7
      if (diff === 0) diff = 7
      key = addDays(today, diff)
      word = `on ${DAYNAMES[i][0].toUpperCase()}${DAYNAMES[i].slice(1)}`
    }
  }
  if (key) {
    const day = live.filter((e) => dayKey(e.starts_at, tz) === key).sort((a, b) => startMs(a) - startMs(b))
    return { text: day.length ? `You have ${day.length} item${day.length === 1 ? '' : 's'} ${word}: ${day.slice(0, 4).map((e) => label(e, tz)).join(', ')}${day.length > 4 ? '…' : ''}.` : `Nothing is scheduled ${word}.`, items: day }
  }

  if (/\bnext\b|what'?s coming|upcoming|this week/.test(q)) {
    const n = upcoming.slice(0, 5)
    return { text: n.length ? `Here's what's coming up.` : 'Nothing upcoming.', items: n }
  }

  return {
    text: 'I can answer from your schedule: “What do I have tomorrow?”, “Show my upcoming deadlines”, “What tasks are overdue?”, or “Remind me 30 minutes before my meeting”. Pro adds conflicts and a daily briefing.',
    items: [],
  }
}
