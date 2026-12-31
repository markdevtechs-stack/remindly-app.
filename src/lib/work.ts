import type { ActivityRow, WorkStatus } from '../types'
import { dayKey, addDays } from './time'

export const isTaskLike = (a: ActivityRow) => a.type === 'assignment' || a.type === 'task'
export const isDone = (a: ActivityRow) => a.status === 'completed'
const dueMs = (a: ActivityRow) => (a.due_at ? new Date(a.due_at).getTime() : null)

export function isActivityOverdue(a: ActivityRow, now: Date): boolean {
  const d = dueMs(a)
  return isTaskLike(a) && !isDone(a) && !a.archived_at && d !== null && d < now.getTime()
}

/** Overdue is worked out from the date; everything else is the status the user (or provider) set. */
export function activityStatus(a: ActivityRow, now: Date): WorkStatus | 'overdue' | null {
  if (!isTaskLike(a)) return null
  return isActivityOverdue(a, now) ? 'overdue' : a.status ?? 'new'
}

export type Bucket = 'all' | 'new' | 'tasks' | 'announcements' | 'files' | 'meetings' | 'done'
export const BUCKET_LABEL: Record<Bucket, string> = { all: 'All', new: 'New', tasks: 'Assignments and tasks', announcements: 'Announcements', files: 'Files', meetings: 'Meetings', done: 'Completed' }

const inBucket = (a: ActivityRow, b: Bucket): boolean => {
  const live = !a.archived_at
  if (b === 'done') return !!a.archived_at || (isTaskLike(a) && isDone(a))
  if (!live) return false
  if (b === 'all') return !(isTaskLike(a) && isDone(a))
  if (b === 'new') return !a.read_at
  if (b === 'tasks') return isTaskLike(a) && !isDone(a)
  if (b === 'announcements') return a.type === 'announcement' || a.type === 'mention'
  if (b === 'files') return a.type === 'file'
  return a.type === 'meeting'
}

export function bucketActivities(list: ActivityRow[], now: Date): Record<Bucket, ActivityRow[]> {
  const out: Record<Bucket, ActivityRow[]> = { all: [], new: [], tasks: [], announcements: [], files: [], meetings: [], done: [] }
  for (const a of list) for (const b of Object.keys(out) as Bucket[]) if (inBucket(a, b)) out[b].push(a)
  const recent = (x: ActivityRow, y: ActivityRow) => y.occurred_at.localeCompare(x.occurred_at)
  const saved = (x: ActivityRow, y: ActivityRow) => Number(y.saved) - Number(x.saved)
  for (const b of ['all', 'new', 'announcements', 'files', 'done'] as Bucket[]) out[b].sort((x, y) => saved(x, y) || recent(x, y))
  // work to do: overdue first, then by due date; items without a date last
  out.tasks.sort((x, y) => saved(x, y) || (dueMs(x) ?? Infinity) - (dueMs(y) ?? Infinity))
  out.meetings.sort((x, y) => saved(x, y) || (dueMs(x) ?? new Date(x.occurred_at).getTime()) - (dueMs(y) ?? new Date(y.occurred_at).getTime()))
  void now
  return out
}

export interface WorkHighlights {
  announcements: ActivityRow[]
  tasks: ActivityRow[]
  files: ActivityRow[]
  newCount: number
}

/** What Home leads with, in the order that matters: announcements, work to do, new files. */
export function workHighlights(list: ActivityRow[], now: Date, tz: string): WorkHighlights {
  const soon = addDays(dayKey(now, tz), 3)
  const live = list.filter((a) => !a.archived_at)
  const unread = (a: ActivityRow) => !a.read_at
  const byPriority = (x: ActivityRow, y: ActivityRow) => Number(y.priority === 'high') - Number(x.priority === 'high') || y.occurred_at.localeCompare(x.occurred_at)
  return {
    announcements: live.filter((a) => (a.type === 'announcement' || a.type === 'mention') && unread(a)).sort(byPriority).slice(0, 2),
    tasks: live
      .filter((a) => isTaskLike(a) && !isDone(a) && (isActivityOverdue(a, now) || (a.due_at && dayKey(a.due_at, tz) <= soon) || (unread(a) && a.status === 'new')))
      .sort((x, y) => (dueMs(x) ?? Infinity) - (dueMs(y) ?? Infinity))
      .slice(0, 3),
    files: live.filter((a) => a.type === 'file' && unread(a)).sort((x, y) => y.occurred_at.localeCompare(x.occurred_at)).slice(0, 1),
    newCount: live.filter(unread).length,
  }
}
