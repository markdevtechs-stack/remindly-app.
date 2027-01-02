// All timestamps are stored as UTC ISO strings and rendered in the user's timezone.

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export interface Parts {
  y: number
  m: number
  d: number
  h: number
  min: number
  weekday: number // 0 = Sunday
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fmtCache = new Map<string, Intl.DateTimeFormat>()
function dtf(tz: string, opts: Intl.DateTimeFormatOptions, key: string) {
  const k = tz + key
  let f = fmtCache.get(k)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts })
    fmtCache.set(k, f)
  }
  return f
}

export function partsInTz(date: Date, tz: string): Parts {
  const f = dtf(
    tz,
    { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short', hourCycle: 'h23' },
    'parts',
  )
  const o: Record<string, string> = {}
  for (const p of f.formatToParts(date)) o[p.type] = p.value
  return {
    y: +o.year,
    m: +o.month,
    d: +o.day,
    h: +o.hour % 24,
    min: +o.minute,
    weekday: WEEKDAYS.indexOf(o.weekday),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "YYYY-MM-DD" of the calendar day this instant falls on in tz. */
export function dayKey(date: Date | string, tz: string): string {
  const p = partsInTz(typeof date === 'string' ? new Date(date) : date, tz)
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

export function weekdayOfKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** Offset (minutes, east positive) of tz at the given instant. */
function offsetMin(date: Date, tz: string): number {
  const p = partsInTz(date, tz)
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min)
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000)
}

/** Convert a wall-clock date/time in tz to a UTC Date (DST-safe). */
export function zonedToUtc(dateKey: string, time: string, tz: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, h, min)
  let t = guess - offsetMin(new Date(guess), tz) * 60000
  t = guess - offsetMin(new Date(t), tz) * 60000
  return new Date(t)
}

export function timeOfDay(date: Date | string, tz: string): string {
  const p = partsInTz(typeof date === 'string' ? new Date(date) : date, tz)
  return `${pad(p.h)}:${pad(p.min)}`
}

export function fmtTime(date: Date | string, tz: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return dtf(tz, { hour: 'numeric', minute: '2-digit' }, 'time').format(d)
}

export function fmtTimeKey(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${ap}`
}

export function fmtDayKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...opts }).format(new Date(Date.UTC(y, m - 1, d)))
}

export function fmtDateShort(date: Date | string, tz: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return dtf(tz, { month: 'short', day: 'numeric' }, 'short').format(d)
}

export function fmtFullDate(date: Date | string, tz: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return dtf(tz, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, 'full').format(d)
}

export function greeting(now: Date, tz: string): string {
  const h = partsInTz(now, tz).h
  if (h < 5) return 'Good evening.'
  if (h < 12) return 'Good morning.'
  if (h < 18) return 'Good afternoon.'
  return 'Good evening.'
}

export function relativeFromNow(iso: string, now: Date): string {
  const diff = new Date(iso).getTime() - now.getTime()
  const abs = Math.abs(diff)
  const mins = Math.round(abs / 60000)
  let s: string
  if (mins < 1) return 'now'
  if (mins < 60) s = `${mins} min`
  else if (mins < 60 * 24) {
    const h = Math.round(mins / 60)
    s = `${h} hour${h === 1 ? '' : 's'}`
  } else {
    const d = Math.round(mins / 1440)
    s = `${d} day${d === 1 ? '' : 's'}`
  }
  return diff >= 0 ? `in ${s}` : `${s} ago`
}

export function agoShort(iso: string | null, now: Date): string {
  if (!iso) return 'never'
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return `${Math.round(mins / 1440)}d ago`
}

/** Reminder times offered everywhere. Positive = before, 0 = when it starts, negative = if still not done afterwards. */
export const MISSED_OFFSET = -10
export const OFFSET_CHOICES = [1440, 120, 60, 30, 15, 5, 0, MISSED_OFFSET]

export function offsetLabel(min: number): string {
  if (min < 0) return 'If missed'
  if (min === 0) return 'At time'
  if (min % 1440 === 0) return `${min / 1440} day${min === 1440 ? '' : 's'} before`
  if (min % 60 === 0) return `${min / 60} hour${min === 60 ? '' : 's'} before`
  return `${min} min before`
}

export function listTimezones(): string[] {
  try {
    const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
    if (f) return f('timeZone')
  } catch {
    /* ignore */
  }
  return ['UTC']
}
