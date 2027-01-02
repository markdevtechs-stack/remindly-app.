export type Kind = 'meeting' | 'appointment' | 'deadline' | 'reminder' | 'task'
export type ProviderId =
  | 'personal'
  | 'teams'
  | 'google_meet'
  | 'outlook'
  | 'google_calendar'
  | 'gmail'
  | 'google_classroom'
  | 'google_tasks'
export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly'
export type Plan = 'free' | 'pro'
export type ActivityType = 'assignment' | 'task' | 'announcement' | 'file' | 'meeting' | 'mention'
export type WorkStatus = 'new' | 'not_started' | 'in_progress' | 'completed'
export type ActivityChange = 'new' | 'updated' | 'rescheduled' | 'cancelled'
export type IntegrationStatus = 'connected' | 'synchronizing' | 'disconnected' | 'permission_expired'

export interface EventRow {
  id: string
  user_id: string
  provider: ProviderId
  source_id: string | null
  source_url: string | null
  kind: Kind
  title: string
  description: string | null
  location: string | null
  meeting_link: string | null
  notes: string | null
  starts_at: string
  ends_at: string | null
  all_day: boolean
  important: boolean
  pinned: boolean
  recurrence: Recurrence | null
  reminder_offsets: number[] | null
  completed_at: string | null
  deleted_at: string | null
  /** Statistics: which tracking category this belongs to (Remindly-created items only). */
  category_id?: string | null
  /** Cancelled items never count against completion rates. */
  cancelled_at?: string | null
  created_at: string
  updated_at: string
}

/** Something that happened in a connected app and matters for work or school. Written only by sync. */
export interface ActivityRow {
  id: string
  user_id: string
  provider: Exclude<ProviderId, 'personal'>
  source_id: string // the provider's own id: the key for dedupe
  source_url: string | null // link to the original activity
  type: ActivityType
  title: string
  description: string | null
  context: string | null // course, class, project or workspace
  due_at: string | null
  occurred_at: string // when it happened in the source app
  priority: 'normal' | 'high'
  status: WorkStatus | null // assignments and tasks only; the user's own progress, never inferred from opening
  file_name: string | null
  file_url: string | null // opens through the provider; Remindly does not copy files
  change: ActivityChange
  read_at: string | null
  saved: boolean
  archived_at: string | null
  created_at: string
  updated_at: string
}

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  assignment: 'Assignment',
  task: 'Task',
  announcement: 'Announcement',
  file: 'File',
  meeting: 'Meeting',
  mention: 'Mention',
}

export interface ReminderRow {
  id: string
  user_id: string
  event_id: string
  offset_min: number
  fire_at: string
  status: 'scheduled' | 'delivered' | 'cancelled'
  created_at: string
}

export interface NotificationRow {
  id: string
  user_id: string
  event_id: string | null
  reminder_id: string | null
  title: string
  body: string
  status: 'active' | 'snoozed' | 'dismissed' | 'completed' | 'archived'
  snoozed_until: string | null
  /** set for alerts about work activity; those are shown in the Work inbox */
  activity_id?: string | null
  created_at: string
}

export interface IntegrationRow {
  id: string
  user_id: string
  provider: Exclude<ProviderId, 'personal'>
  status: IntegrationStatus
  account_label: string | null
  last_synced_at: string | null
  error: string | null
}

export type ReminderDefaults = Record<Kind | 'important', number[]>

export interface PrefsRow {
  id: string
  user_id: string
  timezone: string
  theme: 'light' | 'dark' | 'system'
  quiet_enabled: boolean
  quiet_start: string
  quiet_end: string
  defaults: ReminderDefaults
  /** which kinds of work activity raise an alert */
  work_alerts: Record<ActivityType, boolean>
  updated_at: string
}

export interface User {
  id: string
  email: string | null
  name: string
}

export const DEFAULT_REMINDERS: ReminderDefaults = {
  meeting: [15],
  appointment: [60],
  deadline: [1440],
  reminder: [0],
  task: [0],
  important: [1440, 60],
}

export const DEFAULT_WORK_ALERTS: Record<ActivityType, boolean> = {
  assignment: true,
  task: true,
  announcement: true,
  file: true,
  meeting: true,
  mention: true,
}

export const KIND_LABEL: Record<Kind, string> = {
  meeting: 'Meeting',
  appointment: 'Appointment',
  deadline: 'Deadline',
  reminder: 'Reminder',
  task: 'Task',
}

/* ---------------- statistics, attendance and history ---------------- */

/** A separate bucket for statistics (School, Work, Projects...). Apps listed in `providers` feed it automatically. */
export interface CategoryRow {
  id: string
  user_id: string
  name: string
  color: string
  providers: Exclude<ProviderId, 'personal'>[]
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type AttendanceStatus = 'present' | 'absent' | 'not_counted'
export type AttendanceKind = 'class' | 'meeting' | 'appointment' | 'event' | 'other'

export interface AttendanceRow {
  id: string
  user_id: string
  category_id: string | null
  kind: AttendanceKind
  title: string
  description: string | null
  occurred_at: string
  status: AttendanceStatus
  /** set when the record was created from a scheduled event, so it is never counted twice */
  event_id: string | null
  created_at: string
  updated_at: string
}

export type HistoryType = 'created' | 'received' | 'completed' | 'reopened' | 'edited' | 'cancelled' | 'deleted' | 'attendance' | 'deadline'

/** Append-only log shown in Activity history. Statistics never read it, so it can never double count. */
export interface HistoryRow {
  id: string
  user_id: string
  at: string
  type: HistoryType
  subject_id: string | null
  title: string
  category_id: string | null
  detail: string | null
}

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { present: 'Present', absent: 'Absent', not_counted: 'Not counted' }
export const ATTENDANCE_KIND_LABEL: Record<AttendanceKind, string> = { class: 'Class', meeting: 'Meeting', appointment: 'Appointment', event: 'Event', other: 'Other' }
export const HISTORY_LABEL: Record<HistoryType, string> = {
  created: 'Task created',
  received: 'Received',
  completed: 'Completed',
  reopened: 'Reopened',
  edited: 'Edited',
  cancelled: 'Cancelled',
  deleted: 'Deleted',
  attendance: 'Attendance',
  deadline: 'Deadline reached',
}

export const DEFAULT_CATEGORIES: { name: string; color: string; providers: CategoryRow['providers'] }[] = [
  { name: 'School', color: '#3b82f6', providers: ['google_classroom'] },
  { name: 'Work', color: '#8b5cf6', providers: ['teams', 'outlook'] },
  { name: 'Personal', color: '#10b981', providers: [] },
]
