import type { ProviderId } from '../types'

export interface Capabilities {
  /** what Remindly is built to read, through the provider's official API and the permissions you approve */
  reads: string[]
  /** what you can do from Remindly */
  actions: string[]
  /** honest limits: things the provider does not offer, or that depend on your organization */
  limits: string[]
}

/**
 * Written from what each provider's official API is documented to offer. Nothing here is live until
 * the connection exists; the app shows "Not connected" until then. Re-check against the provider docs
 * when building each adapter, and correct this list if a limit turns out different.
 */
export const CAPABILITIES: Record<Exclude<ProviderId, 'personal'>, Capabilities> = {
  teams: {
    reads: ['Meetings and schedule changes from your calendar', 'Assignments, where your school account exposes them'],
    actions: ['Open a meeting, assignment or message in Teams', 'Add a deadline to your schedule', 'Create a reminder for an assignment'],
    limits: [
      'Channel messages, mentions and files need extra permissions that many organizations restrict, so they may not be available to you',
      'Assignments are only available for school (education) accounts',
      'Turning in work and replying happen in Teams',
    ],
  },
  outlook: {
    reads: ['Calendar events, invitations, updates and cancellations', 'Emails you opt in to, only to spot meetings and deadlines'],
    actions: ['Open the event or email in Outlook', 'Add a detected date to your schedule after you confirm'],
    limits: ['Remindly does not change your calendar or answer invitations', 'Ordinary email is not copied into Remindly'],
  },
  google_calendar: {
    reads: ['Events, updated meeting links, reschedules and cancellations', 'Upcoming appointments'],
    actions: ['Open the event or join the meeting', 'Create a reminder for an event'],
    limits: ['Read-only: Remindly does not create or move events in your calendar'],
  },
  gmail: {
    reads: ['Booking confirmations, invitations and assignment emails you opt in to'],
    actions: ['Open the email in Gmail', 'Add a detected date to your schedule after you confirm'],
    limits: [
      'Reading mail uses a restricted Google permission that Google reviews before it can be offered widely',
      'Detected deadlines are suggestions; nothing uncertain is added without your confirmation',
      'Ordinary email is ignored',
    ],
  },
  google_meet: {
    reads: ['Meet links and times from your Google Calendar events'],
    actions: ['Join the meeting'],
    limits: ['Meet has no separate schedule: everything comes through Google Calendar', 'Recordings and chat are not read'],
  },
  google_classroom: {
    reads: ['New assignments and due-date changes', 'Announcements', 'Learning materials, as links that open in Google Drive', 'Grades and feedback, where Classroom returns them to you'],
    actions: ['Open the assignment, announcement or file', 'Add a deadline to your schedule', 'Create a reminder for an assignment', 'Track your own progress in Remindly'],
    limits: [
      'Turning in work happens in Classroom, so Remindly never marks it as handed in',
      'Files are opened through Google Drive; Remindly does not copy or store them',
      'Your school must allow third-party apps to read Classroom',
    ],
  },
  google_tasks: {
    reads: ['Task lists, due dates and completion'],
    actions: ['Mark a task complete', 'Open the task', 'Add a due date to your schedule'],
    limits: ['Google Tasks stores a due date but no time of day'],
  },
}
