import { Bell, CalendarDays, CheckSquare, GraduationCap, Inbox, Mail, Users, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ProviderId } from '../types'

export type Category = 'Meetings' | 'Calendar & mail' | 'School' | 'Work & tasks'

export interface ProviderInfo {
  id: ProviderId
  name: string
  blurb: string
  category: Category | 'Yours'
  icon: LucideIcon
  /** brand-inspired colour used for the icon tile and the soft card tint */
  tint: string
  tile: string // legacy soft background
  provides: string[]
  stage: string
}

const soft = (hex: string) => hex + '1f'

function p(id: ProviderId, name: string, blurb: string, category: ProviderInfo['category'], icon: LucideIcon, tint: string, provides: string[], stage: string): ProviderInfo {
  return { id, name, blurb, category, icon, tint, tile: soft(tint), provides, stage }
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  personal: p('personal', 'My reminders', 'Reminders, appointments and tasks you create here', 'Yours', Bell, '#5B6EE1', ['Personal reminders', 'Appointments', 'Tasks and follow-ups'], ''),

  teams: p('teams', 'Microsoft Teams', 'Meetings and schedules', 'Meetings', Users, '#5B5FC7', ['Upcoming meetings', 'Meeting dates and times', 'Meeting join links'], 'Stage 2 — Microsoft Graph (Calendars.Read)'),
  google_meet: p('google_meet', 'Google Meet', 'Meet links from your calendar', 'Meetings', Video, '#00A88A', ['Meet calls from calendar events', 'Join links'], 'Stage 2 — via Google Calendar'),

  outlook: p('outlook', 'Microsoft Outlook', 'Calendar events and invitations', 'Calendar & mail', Inbox, '#0A78D4', ['Calendar events', 'Invitations and updates', 'Locations and join links'], 'Stage 2 — Microsoft Graph (Calendars.Read)'),
  google_calendar: p('google_calendar', 'Google Calendar', 'Events and appointments', 'Calendar & mail', CalendarDays, '#4A8DF5', ['Appointments and personal events', 'Work events and schedules', 'Event details and locations'], 'Stage 2 — Google Calendar API (calendar.readonly)'),
  gmail: p('gmail', 'Gmail', 'Bookings and important dates', 'Calendar & mail', Mail, '#EA4335', ['Booking confirmations (opt-in)', 'Possible appointments (you confirm each)', 'Emails that need follow-up'], 'Stage 4 — Gmail API (opt-in, limited scope)'),

  google_classroom: p('google_classroom', 'Google Classroom', 'Assignments and due dates', 'School', GraduationCap, '#1FA463', ['Assignments', 'Due dates', 'Class announcements'], 'Stage 4 — Google Classroom API'),

  google_tasks: p('google_tasks', 'Google Tasks', 'Tasks and due dates', 'Work & tasks', CheckSquare, '#3B5BDB', ['Task lists', 'Due dates', 'Completion state'], 'Stage 4 — Google Tasks API'),
}

export const EXTERNAL_PROVIDERS: ProviderId[] = [
  'teams', 'google_meet',
  'outlook', 'google_calendar', 'gmail',
  'google_classroom',
  'google_tasks',
]

// Official logos you add to src/assets/logos/<id>.svg|png are picked up here (see the README in that folder).
const found = import.meta.glob('../assets/logos/*.{svg,png}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const LOGOS: Record<string, string> = {}
for (const [path, url] of Object.entries(found)) {
  const id = path.split('/').pop()!.replace(/\.(svg|png)$/, '')
  LOGOS[id] = url
}
export const logoFor = (id: ProviderId): string | undefined => LOGOS[id]
