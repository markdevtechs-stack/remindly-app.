import type { Kind, Recurrence } from '../types'
import { addDays, dayKey, timeOfDay, weekdayOfKey, zonedToUtc } from './time'

export interface Parsed {
  title: string
  kind: Kind
  dateKey: string | null
  time: string | null // HH:mm
  /** the time was assumed (e.g. "at 6" with no am/pm) — ask the user to check */
  ambiguousTime: boolean
  /** no date was found */
  ambiguousDate: boolean
  /** no time was found; a sensible default was used */
  timeDefaulted: boolean
  recurrence: Recurrence | null
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')

export function parseQuick(input: string, now: Date, tz: string): Parsed {
  let s = ' ' + input.trim().replace(/[.!]+$/, '') + ' '
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = s.match(re)
    if (m && m.index !== undefined) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)
    return m
  }

  const today = dayKey(now, tz)
  let dateKey: string | null = null
  let time: string | null = null
  let ambiguousTime = false
  let timeDefaulted = false
  let deadlineWord = false
  let recurrence: Recurrence | null = null

  // repeats: "every day / daily / every weekday / every week / weekly / every month / every monday"
  {
    const wd = take(new RegExp(`\\s(?:every|each)\\s+(${WEEKDAYS.join('|')})s?\\b`, 'i'))
    if (wd) {
      recurrence = 'weekly'
      s = s + ` ${wd[1]} `
    } else if (take(/\s(?:every|each)\s+weekdays?\b|\sweekdays\b/i)) recurrence = 'weekdays'
    else if (take(/\s(?:every|each)\s+day\b|\sdaily\b|\severyday\b/i)) recurrence = 'daily'
    else if (take(/\s(?:every|each)\s+week\b|\sweekly\b/i)) recurrence = 'weekly'
    else if (take(/\s(?:every|each)\s+month\b|\smonthly\b/i)) recurrence = 'monthly'
  }

  // "before / by / due" marks a deadline
  if (take(/\s(?:before|by|until|due(?:\s+on)?)\s+(?=\S)/i)) deadlineWord = true

  // relative: in 30 minutes / in 2 hours / in a day
  const rel = take(/\sin\s+(\d+|an?|half an)\s+(minute|min|hour|hr|day)s?\b/i)
  if (rel) {
    const n = /^\d+$/.test(rel[1]) ? +rel[1] : rel[1].startsWith('half') ? 0.5 : 1
    const unit = rel[2].toLowerCase()
    const ms = unit.startsWith('min') ? 60000 : unit.startsWith('h') ? 3600000 : 86400000
    const at = new Date(now.getTime() + n * ms)
    dateKey = dayKey(at, tz)
    time = timeOfDay(at, tz)
  }

  // explicit time with am/pm
  if (!time) {
    const m = take(/\s(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?(?=\W)/i)
    if (m) {
      let h = +m[1] % 12
      if (m[3].toLowerCase() === 'p') h += 12
      time = `${pad(h)}:${m[2] ?? '00'}`
    }
  }
  if (!time && take(/\s(?:at\s+)?noon\b/i)) time = '12:00'
  if (!time && take(/\s(?:at\s+)?midnight\b/i)) time = '00:00'
  // 24h clock: 14:30
  if (!time) {
    const m = take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\W)/i)
    if (m) {
      time = `${pad(+m[1])}:${m[2]}`
      if (+m[1] >= 1 && +m[1] <= 12 && !/^0/.test(m[1])) ambiguousTime = true
      if (+m[1] > 12 || /^0/.test(m[1])) ambiguousTime = false
    }
  }
  // bare hour: "at 6"
  if (!time) {
    const m = take(/\sat\s+(\d{1,2})(?=\W)/i)
    if (m && +m[1] >= 1 && +m[1] <= 23) {
      let h = +m[1]
      if (h <= 12) {
        ambiguousTime = true
        if (h >= 1 && h <= 6) h += 12 // "at 3" is far more likely afternoon
        else if (h === 12) h = 12
      }
      time = `${pad(h)}:00`
    }
  }

  // day words
  if (!dateKey) {
    if (take(/\sday after tomorrow\b/i)) dateKey = addDays(today, 2)
    else if (take(/\s(?:tomorrow|tmrw|tmr)\b/i)) dateKey = addDays(today, 1)
    else if (take(/\stonight\b/i)) {
      dateKey = today
      if (!time) time = '20:00'
      timeDefaulted = true
    } else if (take(/\stoday\b/i)) dateKey = today
  }
  // part of day
  if (!time) {
    const m = take(/\s(?:in the\s+)?(morning|afternoon|evening)\b/i)
    if (m) {
      time = { morning: '09:00', afternoon: '15:00', evening: '18:00' }[m[1].toLowerCase() as 'morning']
      timeDefaulted = true
    }
  }
  // weekday
  if (!dateKey) {
    const m = take(new RegExp(`\\s(?:(?:on|this|next)\\s+)?(${WEEKDAYS.join('|')}|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\\b`, 'i'))
    if (m) {
      const w = m[1].toLowerCase()
      const target = WEEKDAYS.findIndex((d) => d.startsWith(w.slice(0, 3)))
      let diff = (target - weekdayOfKey(today) + 7) % 7
      if (diff === 0) diff = 7
      dateKey = addDays(today, diff)
    }
  }
  // "dec 25", "december 25th", "25 dec"
  if (!dateKey) {
    const m1 = take(new RegExp(`\\s(?:on\\s+)?(${MONTHS.join('|')})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'))
    const m2 = !m1 ? take(new RegExp(`\\s(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')})[a-z]*\\b`, 'i')) : null
    const mm = m1 ? [m1[1], m1[2]] : m2 ? [m2[2], m2[1]] : null
    if (mm) dateKey = resolveMonthDay(MONTHS.indexOf(mm[0].toLowerCase().slice(0, 3)) + 1, +mm[1] || +mm[1], today)
  }
  // numeric m/d
  if (!dateKey) {
    const m = take(/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})(?=\W)/)
    if (m) dateKey = resolveMonthDay(+m[1], +m[2], today)
  }

  // kind
  const lower = input.toLowerCase()
  let kind: Kind = 'reminder'
  if (deadlineWord || /\b(due|deadline)\b/.test(lower)) kind = 'deadline'
  else if (/\bmeeting\b/.test(lower)) kind = 'meeting'
  else if (/\b(appointment|doctor|dentist|interview|haircut|check-?up|consultation|dinner|lunch)\b/.test(lower)) kind = 'appointment'
  else if (!/\bremind/.test(lower) && /^\s*(finish|submit|complete|write|buy|send|do|prepare|review|pay)\b/.test(lower)) kind = 'task'

  // defaults
  const ambiguousDate = !dateKey
  if (!time) {
    time = kind === 'deadline' || kind === 'task' ? '09:00' : null
    if (time) timeDefaulted = true
  }
  if (!dateKey && time) {
    // time given, no date: today if still ahead, otherwise tomorrow
    const at = zonedToUtc(today, time, tz)
    dateKey = at.getTime() > now.getTime() ? today : addDays(today, 1)
  }
  if (!dateKey && !time) {
    // nothing at all — leave unresolved, the UI asks
  }

  // title
  let t = s
    .replace(/\s+/g, ' ')
    .replace(/^\s*(?:please\s+)?remind\s+me\s+(?:to|that|about)?\s*/i, '')
    .replace(/^\s*to\s+/i, '')
    .replace(/\s+(?:on|at|by|before|for|in|the)\s*$/i, '')
    .replace(/\s+(?:on|at|by|before|for|in)\s*$/i, '')
    .replace(/^\s*(?:on|at)\s+/i, '')
    .trim()
  t = t.replace(/[,;:\-]+$/, '').trim()
  if (t) t = t[0].toUpperCase() + t.slice(1)

  return { title: t, kind, dateKey, time, ambiguousTime, ambiguousDate, timeDefaulted, recurrence }
}

function resolveMonthDay(month: number, day: number, today: string): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const y = +today.slice(0, 4)
  let key = `${y}-${pad(month)}-${pad(day)}`
  if (key < today) key = `${y + 1}-${pad(month)}-${pad(day)}`
  return key
}

/** Compact one-line summary used in the confirmation preview. */
export function parsedStart(p: Parsed, tz: string): Date | null {
  if (!p.dateKey || !p.time) return null
  return zonedToUtc(p.dateKey, p.time, tz)
}

