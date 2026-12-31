import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Check, Lock, Plus } from 'lucide-react'
import { useApp, useNow, useReminderMap, useTz, useUi, useUnified } from '../state/app'
import { Badge, Button, Card, CircleBtn, EmptyState, IconTile, PageHeader } from '../components/ui'
import { EventRowItem } from '../components/EventRow'
import { STATUS_TEXT, statusOf } from '../components/AppCard'
import { PROVIDERS, logoFor } from '../lib/providers'
import { agoShort } from '../lib/time'
import { CAPABILITIES } from '../lib/capabilities'
import { isUpcoming } from '../lib/select'
import type { ProviderId } from '../types'
import { useActions } from '../state/app'

export default function AppDetailPage() {
  const { provider } = useParams()
  const id = provider as ProviderId
  const info = PROVIDERS[id]
  const nav = useNavigate()
  const now = useNow()
  const tz = useTz()
  const { openCreate } = useUi()
  const actions = useActions()
  const row = useApp((s) => s.integrations.find((i) => i.provider === id))
  const lastSynced = useApp((s) => s.lastSynced)
  const events = useUnified()
  const remMap = useReminderMap()

  if (!info) {
    return (
      <Card>
        <EmptyState icon={Lock} title="Application not found" action={<Button onClick={() => nav('/')}>Back to home</Button>} />
      </Card>
    )
  }
  const status = statusOf(id, row)
  const st = id === 'personal' ? { text: 'Active', tone: 'success' as const } : STATUS_TEXT[status]
  const mine = events.filter((e) => e.provider === id && isUpcoming(e, now))
  const connected = status === 'connected' || status === 'synchronizing'

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={info.name}
        left={
          <Link to="/settings" aria-label="Back to settings">
            <CircleBtn tabIndex={-1}>
              <ChevronLeft size={22} strokeWidth={1.8} />
            </CircleBtn>
          </Link>
        }
      />

      <Card className="p-5">
        <div className="flex items-center gap-3">
          <IconTile icon={info.icon} tint={info.tint} tile={info.tile} size={52} logo={logoFor(id)} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold leading-tight tracking-tight">{info.name}</h1>
            <p className="text-sm text-sub">{info.blurb}</p>
            <div className="mt-2">
              <Badge tone={st.tone} dot>
                {st.text}
              </Badge>
            </div>
          </div>
        </div>

        {id === 'personal' ? (
          <p className="mt-4 text-sm text-sub">{lastSynced ? `Saved to your account · last synced ${agoShort(lastSynced, now)}` : 'Saved on this device.'}</p>
        ) : connected ? (
          <div className="mt-4 text-sm text-sub">
            <p>{row?.account_label ?? 'Connected account'}</p>
            <p>Last synchronized {agoShort(row?.last_synced_at ?? null, now)}</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {status === 'permission_expired' && <p className="rounded-2xl bg-warning/15 px-3 py-2 text-[13px]">Permission expired. Reconnect to resume syncing.</p>}
            <p className="text-sm font-medium">When connected, this will bring in</p>
            <ul className="space-y-1.5 text-sm text-sub">
              {info.provides.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <Check size={14} className="shrink-0 text-success" /> {p}
                </li>
              ))}
            </ul>
            <p className="text-xs text-sub">Uses the provider's official sign-in. You choose what to share and can disconnect at any time.</p>
            <Button variant="primary" disabled icon={Lock}>
              Connect — available in {info.stage.split(' — ')[0]}
            </Button>
            <p className="text-xs text-sub">{info.stage}. Nothing is imported until you connect, and no sample data is shown.</p>
          </div>
        )}
      </Card>

      {id !== 'personal' && row?.error && (
        <p className="rounded-2xl bg-error/10 px-3.5 py-2.5 text-[13px]">Last sync failed: {row.error}. Showing what was saved before.</p>
      )}

      {id !== 'personal' && (
        <Card className="space-y-4 p-5">
          <h2 className="text-[15px] font-semibold">What Remindly can and can't do here</h2>
          <CapList title="Reads" items={CAPABILITIES[id].reads} icon="check" />
          <CapList title="You can" items={CAPABILITIES[id].actions} icon="check" />
          <CapList title="Limits" items={CAPABILITIES[id].limits} icon="dot" />
          <p className="text-xs text-sub">Based on what the provider's official API offers. If something isn't available to your account, Remindly says so instead of pretending.</p>
        </Card>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Upcoming</h2>
          {id === 'personal' && (
            <Button size="sm" icon={Plus} onClick={() => openCreate()}>
              Create
            </Button>
          )}
        </div>
        {mine.length === 0 ? (
          <div className="rounded-card border border-line bg-surface shadow-card">
            <EmptyState
              icon={info.icon}
              title={id === 'personal' ? 'No upcoming reminders' : connected ? 'No upcoming events' : 'Nothing to show yet'}
              body={id === 'personal' ? 'Create a reminder, appointment or task.' : connected ? 'Events will appear here after the next sync.' : 'Connect this application to see its events here.'}
            />
          </div>
        ) : (
          <div className="stagger space-y-2.5">
            {mine.map((e) => (
              <EventRowItem key={e.id} ev={e} now={now} tz={tz} reminders={remMap.get(e.id)} showDate onToggle={(i, d) => actions.setComplete(i, d)} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function CapList({ title, items, icon }: { title: string; items: string[]; icon: 'check' | 'dot' }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-sub">{title}</p>
      <ul className="space-y-1.5 text-sm">
        {items.map((i) => (
          <li key={i} className="flex items-start gap-2">
            {icon === 'check' ? <Check size={14} className="mt-1 shrink-0 text-success" /> : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-sub" />}
            <span className={icon === 'dot' ? 'text-sub' : ''}>{i}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
