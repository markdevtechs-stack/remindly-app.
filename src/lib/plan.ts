import { ASSISTANT_ENABLED } from './features'
import type { Plan } from '../types'

/** What each plan includes. Reminder delivery is never reduced on Free. */
export const FREE_INTEGRATION_LIMIT = 2

export const PRO_FEATURES = [
  'Unlimited connected applications',
  'Schedule conflict detection with free-time suggestions',
  ...(ASSISTANT_ENABLED ? ['Daily briefing and conflict answers in the assistant'] : []),
  'Search filters by type',
  'Full statistics: month and year views, charts, comparisons and history',
  'Interactive statistics: record and edit attendance, categories, activity log and logging work done elsewhere',
  'Deadline suggestions from email and school apps (arrive with those connections)',
]

export const FREE_FEATURES = [
  'Reminders, recurring reminders, snooze and reschedule',
  'Schedule: day, week and month',
  'Daily overview and notifications',
  `Up to ${FREE_INTEGRATION_LIMIT} connected applications`,
  'Manual tasks and basic search',
  'Basic statistics to view: what you finished and simple numbers for today and this week',
]

export const isPro = (plan: Plan) => plan === 'pro'
