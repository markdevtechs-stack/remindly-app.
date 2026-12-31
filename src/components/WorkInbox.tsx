import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Layers } from 'lucide-react'
import { useApp, useNow } from '../state/app'
import { ActivityCard } from './ActivityCard'
import { EmptyState, Skeleton, cx } from './ui'
import { PROVIDERS, logoFor } from '../lib/providers'
import type { ProviderId } from '../types'
import { BUCKET_LABEL, bucketActivities } from '../lib/work'
import type { Bucket } from '../lib/work'

const TABS: Bucket[] = ['all', 'new', 'tasks', 'announcements', 'files', 'meetings', 'done']
const TAB_TEXT: Record<Bucket, string> = { ...BUCKET_LABEL, tasks: 'Tasks' }
const EMPTY: Record<Bucket, [string, string]> = {
  all: ["You're all caught up", 'Everything from your apps shows up here.'],
  new: ["You're all caught up", 'New activity from your apps shows up here.'],
  tasks: ['No assignments or tasks', 'Assignments and tasks from your apps are listed here, soonest first.'],
  announcements: ['No announcements', 'Class and team announcements appear here.'],
  files: ['No new files', 'Lesson files and materials open through the app that shared them.'],
  meetings: ['No meetings from your apps', 'New and changed meetings appear here.'],
  done: ['Nothing completed yet', 'Work you mark done and items you archive are kept here.'],
}

/** The work inbox: everything important from connected apps, organized by what you need to do with it. */
export function WorkInbox() {
  const now = useNow(30000)
  const hydrated = useApp((s) => s.hydrated)
  const activities = useApp((s) => s.activities)
  const integrations = useApp((s) => s.integrations)
  const [tab, setTab] = useState<Bucket>('all')
  const [app, setApp] = useState<ProviderId | 'all'>('all')
  const apps = useMemo(() => {
    const ids = new Set<ProviderId>(activities.map((a) => a.provider))
    integrations.forEach((i) => i.status !== 'disconnected' && ids.add(i.provider))
    return [...ids]
  }, [activities, integrations])
  const filtered = useMemo(() => (app === 'all' ? activities : activities.filter((a) => a.provider === app)), [activities, app])
  const buckets = useMemo(() => bucketActivities(filtered, now), [filtered, now])
  const connected = integrations.some((i) => i.status === 'connected' || i.status === 'synchronizing')
  const broken = integrations.filter((i) => i.status === 'permission_expired' || (i.error && i.status !== 'disconnected'))
  const list = buckets[tab]

  return (
    <div className="space-y-4">
      {broken.map((i) => (
        <div key={i.id} className="flex items-start gap-3 rounded-2xl bg-error/10 px-3.5 py-3 text-[13px]">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-error" />
          <p className="flex-1">
            <span className="font-medium">{PROVIDERS[i.provider].name}</span>: {i.status === 'permission_expired' ? 'sign-in expired, so new activity is not coming in.' : `last sync failed (${i.error}).`}{' '}
            <Link to={`/apps/${i.provider}`} className="font-medium text-accent">
              {i.status === 'permission_expired' ? 'Reconnect' : 'Details'}
            </Link>
          </p>
        </div>
      ))}

      <div role="tablist" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx('tap shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-medium', tab === t ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink/70 hover:bg-muted')}>
            {TAB_TEXT[t]}
            {t !== 'done' && t !== 'all' && buckets[t].length > 0 && <span className={cx('ml-1.5', tab === t ? 'opacity-70' : 'text-sub')}>{buckets[t].length}</span>}
          </button>
        ))}
      </div>

      {apps.length > 1 && (
        <div role="group" aria-label="Filter by app" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          {(['all', ...apps] as const).map((id) => {
            const logo = id === 'all' ? undefined : logoFor(id)
            const on = app === id
            return (
              <button key={id} onClick={() => setApp(id)} aria-pressed={on} className={cx('tap inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium', on ? 'border-ink/40 bg-muted text-ink' : 'border-line text-sub hover:bg-muted')}>
                {logo && <img src={logo} alt="" className="size-4 object-contain" />}
                {id === 'all' ? 'All apps' : PROVIDERS[id].name.replace('Microsoft ', '').replace('Google ', '')}
              </button>
            )
          })}
        </div>
      )}

      {!hydrated ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-32 !rounded-card" />
          ))}
        </div>
      ) : list.length > 0 ? (
        <div className="space-y-2.5">
          {list.slice(0, 60).map((a) => (
            <ActivityCard key={a.id} a={a} now={now} />
          ))}
        </div>
      ) : (
        <div className="rounded-card border border-line bg-surface shadow-card">
          {activities.length === 0 && !connected ? (
            <EmptyState
              icon={Layers}
              title="Nothing from your apps yet"
              body="Connect Microsoft Teams, Google Classroom or another app to see assignments, announcements, files and meeting changes here. Nothing is shown until an app is connected."
              action={
                <Link to="/settings#apps" className="tap inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-bg">
                  Connect an application
                </Link>
              }
            />
          ) : (
            <EmptyState icon={Layers} title={EMPTY[tab][0]} body={EMPTY[tab][1]} />
          )}
        </div>
      )}
    </div>
  )
}
