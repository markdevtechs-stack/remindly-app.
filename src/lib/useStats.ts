import { useMemo } from 'react'
import { useApp, useNow, useTz } from '../state/app'
import { buildItems, recap, type Period } from './stats'
import { dayKey } from './time'

export function useRecap(period: Period, anchorKey: string | null, cat: string | 'all') {
  const events = useApp((s) => s.events)
  const activities = useApp((s) => s.activities)
  const categories = useApp((s) => s.categories)
  const history = useApp((s) => s.history)
  const attendance = useApp((s) => s.attendance)
  const now = useNow(60000)
  const tz = useTz()
  const items = useMemo(() => buildItems(events, activities, categories, history), [events, activities, categories, history])
  const key = anchorKey ?? dayKey(now, tz)
  return useMemo(() => recap({ items, attendance, period, anchorKey: key, tz, cat, asOf: now.getTime() }), [items, attendance, period, key, tz, cat, now])
}
