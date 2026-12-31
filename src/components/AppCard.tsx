import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import type { IntegrationRow, IntegrationStatus, ProviderId } from '../types'
import { PROVIDERS } from '../lib/providers'
import { agoShort } from '../lib/time'
import { cx } from './ui'

export const STATUS_TEXT: Record<IntegrationStatus, { text: string; tone: 'success' | 'accent' | 'neutral' | 'warning' }> = {
  connected: { text: 'Connected', tone: 'success' },
  synchronizing: { text: 'Syncing…', tone: 'accent' },
  disconnected: { text: 'Not connected', tone: 'neutral' },
  permission_expired: { text: 'Reconnect needed', tone: 'warning' },
}

export function statusOf(provider: ProviderId, row: IntegrationRow | undefined): IntegrationStatus {
  if (provider === 'personal') return 'connected'
  return row?.status ?? 'disconnected'
}

const TONE_CLS = { success: 'text-success', accent: 'text-accent', neutral: 'text-sub', warning: 'text-warning' }

export function AppCard({ provider, row, upcoming, now, syncLabel }: { provider: ProviderId; row?: IntegrationRow; upcoming: number; now: Date; syncLabel?: string }) {
  const p = PROVIDERS[provider]
  const status = statusOf(provider, row)
  const st = provider === 'personal' ? { text: 'Active', tone: 'success' as const } : STATUS_TEXT[status]
  const connected = status === 'connected' || status === 'synchronizing'
  const sync = syncLabel ?? (connected ? `Synced ${agoShort(row?.last_synced_at ?? null, now)}` : status === 'permission_expired' ? 'Sync paused' : 'Not synced')
  const Icon = p.icon
  return (
    <Link to={`/apps/${provider}`} className="tap lift flex min-h-[132px] flex-col justify-between rounded-card border border-line bg-surface p-4 shadow-card hover:bg-muted/40">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium leading-tight">{p.name}</p>
        <p className={cx('mt-1 flex items-center gap-1.5 text-xs font-medium', TONE_CLS[st.tone])}>
          <span className="size-1.5 rounded-full bg-current" />
          {st.text}
        </p>
      </div>
      <div className="flex items-end justify-between gap-2">
        <Icon size={26} strokeWidth={1.7} style={{ color: p.tint }} />
        <div className="text-right text-[11px] leading-4 text-sub">
          <p>{connected ? `${upcoming} upcoming` : 'No events'}</p>
          <p>{sync}</p>
        </div>
      </div>
    </Link>
  )
}

export function ConnectCard() {
  return (
    <Link
      to="/settings#apps"
      className="tap lift flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line bg-transparent p-4 text-sub hover:bg-surface hover:text-ink"
    >
      <span className="grid size-10 place-items-center rounded-full border border-line bg-surface">
        <Plus size={20} />
      </span>
      <span className="text-sm font-medium">Connect application</span>
    </Link>
  )
}
