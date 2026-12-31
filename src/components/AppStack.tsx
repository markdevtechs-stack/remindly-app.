import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Layers, Plus } from 'lucide-react'
import type { IntegrationRow, ProviderId } from '../types'
import type { UnifiedEvent } from '../lib/dedupe'
import { EXTERNAL_PROVIDERS, PROVIDERS, logoFor } from '../lib/providers'
import { agoShort, fmtDateShort, fmtTime } from '../lib/time'
import { STATUS_TEXT, statusOf } from './AppCard'
import { Button, IconTile, Sheet, cx } from './ui'

const BASE = 96 // height of a card row
const PEEK = 12 // visible strip of stacked cards behind the front one
const GAP = 10
const MAX_BEHIND = 3
const TONE = { success: 'text-success', accent: 'text-accent', neutral: 'text-sub', warning: 'text-warning' }

type Id = ProviderId | 'all' | 'add'

const ALL_INFO = { name: 'All upcoming', tint: '#475569', icon: Layers }

interface Props {
  events: UnifiedEvent[] // upcoming events, chronological
  integrations: IntegrationRow[]
  personalSync: string
  now: Date
  tz: string
  onCreate: () => void
}

export function AppStack({ events, integrations, personalSync, now, tz, onCreate }: Props) {
  const isConnected = (p: ProviderId) => ['connected', 'synchronizing'].includes(statusOf(p, integrations.find((i) => i.provider === p)))
  const connectedApps = EXTERNAL_PROVIDERS.filter(isConnected)
  const ids: Id[] = ['personal', ...connectedApps, 'all', 'add']
  const [picker, setPicker] = useState(false)
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches)
  const [focus, setFocus] = useState<Id | null>(null)
  const detail = useRef<Partial<Record<Id, HTMLDivElement | null>>>({})
  const [dh, setDh] = useState<Partial<Record<Id, number>>>({})
  const drag = useRef<{ y: number } | null>(null)
  const swiped = useRef(false)

  // measure the expandable body of every card so tops can be computed (keeps transitions smooth)
  useLayoutEffect(() => {
    const next: Partial<Record<Id, number>> = {}
    let changed = false
    for (const id of ids) {
      const h = detail.current[id]?.scrollHeight ?? 0
      next[id] = h
      if (h !== dh[id]) changed = true
    }
    if (changed) setDh(next)
  })

  const heightOf = (id: Id) => BASE + (open && focus === id ? dh[id] ?? 0 : 0)
  const tops: number[] = []
  let acc = 0
  ids.forEach((id, i) => {
    tops.push(acc)
    acc += heightOf(id) + GAP
    void i
  })
  const collapsedH = BASE + Math.min(ids.length - 1, MAX_BEHIND) * (PEEK + 3)
  const expandedH = acc - GAP
  const connectedCount = connectedApps.length

  const toggle = (v: boolean) => {
    setOpen(v)
    if (!v) setFocus(null)
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`Connected applications. ${open ? 'Swipe up or press Enter to collapse' : 'Swipe down or press Enter to see all'}`}
        className="mb-3 cursor-grab select-none outline-offset-4"
        style={{ touchAction: 'none' }}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(!open))}
        onClick={() => {
          if (swiped.current) {
            swiped.current = false
            return
          }
          toggle(!open)
        }}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY }
          swiped.current = false
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const dy = e.clientY - drag.current.y
          if (dy > 24 && !open) {
            swiped.current = true
            drag.current = null
            toggle(true)
          } else if (dy < -24 && open) {
            swiped.current = true
            drag.current = null
            toggle(false)
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <h2 className="text-[15px] font-semibold">Connected applications</h2>
        <p className="text-xs text-sub">{open ? 'Tap a card to see what’s coming up' : connectedCount > 0 ? `${connectedCount} connected` : 'Only your own reminders so far'}</p>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line" aria-hidden />
      </div>

      <div
        className="relative"
        style={{ height: open ? expandedH : collapsedH, transition: 'height 420ms cubic-bezier(0.22,1,0.36,1)', touchAction: open ? 'auto' : 'none' }}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY }
          swiped.current = false
        }}
        onPointerMove={(e) => {
          if (!drag.current || open) return
          if (e.clientY - drag.current.y > 24) {
            swiped.current = true
            drag.current = null
            setOpen(true)
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {ids.map((id, i) => {
          const behind = !open ? Math.min(i, MAX_BEHIND) : 0
          const scale = 1 - behind * 0.04
          const y = open ? tops[i] : behind * (PEEK + 3)
          const focused = open && focus === id
          const hidden = !open && i > MAX_BEHIND
          if (id === 'add') {
            return (
              <div
                key={id}
                className="absolute inset-x-0 top-0 overflow-hidden rounded-card border border-dashed border-line bg-surface/60"
                style={{ height: BASE - 24, transform: `translateY(${y}px) scale(${scale})`, transformOrigin: 'top center', zIndex: ids.length - i, opacity: hidden ? 0 : 1, pointerEvents: open ? 'auto' : 'none', transition: 'transform 420ms cubic-bezier(0.22,1,0.36,1), opacity 300ms' }}
              >
                <button onClick={() => setPicker(true)} className="tap flex h-full w-full items-center gap-3 px-4 text-left text-sub hover:text-ink" tabIndex={open ? 0 : -1}>
                  <span className="grid size-11 place-items-center rounded-full border border-line bg-surface">
                    <Plus size={20} />
                  </span>
                  <span className="text-[15px] font-medium">Connect application</span>
                </button>
              </div>
            )
          }
          const isAll = id === 'all'
          const info = isAll ? { ...ALL_INFO, tile: '', provides: [] as string[], stage: '' } : PROVIDERS[id as ProviderId]
          const row = isAll ? undefined : integrations.find((r) => r.provider === id)
          const status = isAll ? 'connected' : statusOf(id as ProviderId, row)
          const st = isAll ? { text: 'Everything', tone: 'accent' as const } : id === 'personal' ? { text: 'Active', tone: 'success' as const } : STATUS_TEXT[status]
          const connected = status === 'connected' || status === 'synchronizing'
          const mine = isAll ? events : events.filter((e) => e.provider === id)
          const sync = id === 'personal' ? personalSync : isAll ? 'All sources' : connected ? `Synced ${agoShort(row?.last_synced_at ?? null, now)}` : 'Not synced'
          return (
            <div
              key={id}
              className="absolute inset-x-0 top-0 overflow-hidden rounded-card border shadow-card"
              style={{
                background: `color-mix(in srgb, ${info.tint} ${focused ? 14 : 10}%, var(--surface))`,
                borderColor: `color-mix(in srgb, ${info.tint} ${focused ? 38 : 20}%, var(--border))`,
                height: heightOf(id),
                transform: `translateY(${y}px) scale(${scale})`,
                transformOrigin: 'top center',
                zIndex: ids.length - i,
                opacity: hidden ? 0 : 1,
                pointerEvents: hidden ? 'none' : 'auto',
                transition: 'transform 420ms cubic-bezier(0.22,1,0.36,1), height 420ms cubic-bezier(0.22,1,0.36,1), opacity 300ms',
              }}
            >
              <button
                className="tap flex w-full items-center gap-3 px-4 text-left"
                style={{ height: BASE }}
                aria-expanded={open ? focused : false}
                aria-label={open ? info.name : `${info.name}. Show all applications`}
                onClick={() => {
                  if (swiped.current) {
                    swiped.current = false
                    return
                  }
                  if (!open) return setOpen(true)
                  setFocus(focused ? null : id)
                }}
              >
                <span className={cx('flex min-w-0 flex-1 items-center gap-3 transition-opacity duration-200', !open && i > 0 && 'opacity-0')}>
                  <IconTile icon={info.icon} tint={info.tint} tile={info.tile} size={54} logo={isAll ? undefined : logoFor(id as ProviderId)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{info.name}</span>
                    <span className={cx('flex items-center gap-1.5 text-xs font-medium', TONE[st.tone])}>
                      <span className="size-1.5 rounded-full bg-current" />
                      {st.text}
                      <span className="font-normal text-sub">· {connected ? `${mine.length} upcoming` : sync}</span>
                    </span>
                  </span>
                  <ChevronRight size={18} className={cx('shrink-0 text-sub transition-transform duration-300', focused && 'rotate-90', !open && 'opacity-0')} />
                </span>
              </button>

              <div ref={(el) => (detail.current[id] = el)} aria-hidden={!focused} {...(focused ? {} : ({ inert: '' } as object))} className={cx('px-4 pb-4 transition-opacity duration-300', focused ? 'opacity-100 delay-100' : 'opacity-0')}>
                <div className="space-y-3 border-t pt-3" style={{ borderColor: `color-mix(in srgb, ${info.tint} 20%, var(--border))` }}>
                  <p className="text-xs text-sub">{isAll ? 'Everything coming up, from all your sources.' : id === 'personal' ? 'Reminders, appointments and tasks you create here.' : connected ? `${row?.account_label ?? 'Connected account'} · ${sync}` : info.provides.join(' · ')}</p>
                  {mine.length > 0 ? (
                    <ul className="space-y-1">
                      {mine.slice(0, 5).map((e) => (
                        <li key={e.id}>
                          <Link to={`/event/${e.id}`} className="tap flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-bg/60">
                            <span className="truncate text-sm">{e.title}</span>
                            <span className="shrink-0 text-xs text-sub">
                              {fmtDateShort(e.starts_at, tz)}, {fmtTime(e.starts_at, tz)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-sub">{isAll || id === 'personal' ? 'Nothing upcoming — you’re all caught up.' : 'No upcoming events.'}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {id === 'personal' ? (
                      <Button size="sm" variant="primary" icon={Plus} onClick={onCreate}>
                        New reminder
                      </Button>
                    ) : null}
                    <Link to={isAll ? '/schedule' : id === 'personal' ? '/schedule' : `/apps/${id}`}>
                      <Button size="sm" tabIndex={-1}>
                        {isAll ? 'Open schedule' : id === 'personal' ? 'Open schedule' : 'Manage'}
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <Sheet open={picker} onClose={() => setPicker(false)} title="Connect an application">
        <p className="mb-4 text-sm text-sub">Pick an app to see what it will bring in. Connections open with each app's official sign-in; nothing is imported until you approve it.</p>
        {(['Meetings', 'Calendar & mail', 'School', 'Work & tasks'] as const).map((cat) => (
          <div key={cat} className="mb-4">
            <p className="mb-1.5 px-1 text-[13px] font-medium text-sub">{cat}</p>
            <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
              {EXTERNAL_PROVIDERS.filter((p) => PROVIDERS[p].category === cat && !isConnected(p)).map((p) => {
                const info = PROVIDERS[p]
                return (
                  <Link key={p} to={`/apps/${p}`} onClick={() => setPicker(false)} className="tap flex items-center gap-3 px-3.5 py-3 hover:bg-muted/50">
                    <IconTile icon={info.icon} tint={info.tint} tile={info.tile} size={38} logo={logoFor(p)} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{info.name}</span>
                      <span className="block truncate text-xs text-sub">{info.blurb}</span>
                    </span>
                    <span className="shrink-0 text-xs text-sub">{info.stage.split(' — ')[0]}</span>
                    <ChevronRight size={16} className="shrink-0 text-sub" />
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </Sheet>
    </div>
  )
}
