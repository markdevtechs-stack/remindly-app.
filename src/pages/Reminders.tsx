import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useActions, useApp, useNow, useReminderMap, useTz, useUi, useUnified } from '../state/app'
import { EventRowItem } from '../components/EventRow'
import { Button, PageHeader, Segmented } from '../components/ui'
import { isUpcoming } from '../lib/select'
import { ActivityCard } from '../components/ActivityCard'
import { bucketActivities } from '../lib/work'

/** Only the reminders, appointments and tasks the user created in Remindly. */
export default function RemindersPage() {
  const now = useNow()
  const tz = useTz()
  const actions = useActions()
  const { openCreate, openActions } = useUi()
  const hydrated = useApp((s) => s.hydrated)
  const events = useUnified()
  const remMap = useReminderMap()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'upcoming' | 'done'>(params.get('tab') === 'done' ? 'done' : 'upcoming')
  const activities = useApp((s) => s.activities)
  const doneWork = useMemo(() => bucketActivities(activities, now).done, [activities, now])

  const mine = events.filter((e) => e.provider === 'personal' && !e.deleted_at)
  const upcoming = mine.filter((e) => !e.completed_at && (isUpcoming(e, now) || new Date(e.starts_at) < now)).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))
  const done = mine.filter((e) => e.completed_at).sort((a, b) => +new Date(b.completed_at!) - +new Date(a.completed_at!))
  const list = tab === 'upcoming' ? upcoming : done

  return (
    <div className="space-y-5 lg:max-w-2xl">
      <PageHeader title="My reminders" right={<Button size="sm" variant="primary" icon={Plus} onClick={() => openCreate()}>New</Button>} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: `Upcoming${upcoming.length ? ` · ${upcoming.length}` : ''}` },
          { value: 'done', label: 'Completed' },
        ]}
      />
      {!hydrated ? null : list.length === 0 && !(tab === 'done' && doneWork.length > 0) ? (
        <p className="py-12 text-center text-[15px] text-sub">{tab === 'upcoming' ? 'No reminders yet. Tap + to add one.' : 'Nothing completed yet.'}</p>
      ) : list.length === 0 ? null : (
        <div className="stagger space-y-2.5">
          {list.map((e) => (
            <EventRowItem key={e.id} ev={e} now={now} tz={tz} reminders={remMap.get(e.id)} onToggle={(id, d) => actions.setComplete(id, d)} onMore={openActions} />
          ))}
        </div>
      )}
      {hydrated && tab === 'done' && doneWork.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="px-1 pt-2 text-[13px] font-medium text-sub">From your apps</h2>
          {doneWork.slice(0, 40).map((a) => (
            <ActivityCard key={a.id} a={a} now={now} />
          ))}
        </section>
      )}
    </div>
  )
}
