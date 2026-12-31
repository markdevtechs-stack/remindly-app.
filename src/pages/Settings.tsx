import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bell, Check, ChevronRight, Globe, Moon, Palette, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useActions, useApp } from '../state/app'
import { useAuth } from '../state/auth'
import { Card, Disclosure, IconTile, PageHeader, Segmented, Switch, Button, cx } from '../components/ui'
import { STATUS_TEXT, statusOf } from '../components/AppCard'
import { EXTERNAL_PROVIDERS, PROVIDERS, logoFor } from '../lib/providers'
import { listTimezones, offsetLabel } from '../lib/time'
import { KIND_LABEL, ACTIVITY_LABEL } from '../types'
import type { ActivityType, Kind } from '../types'
import { FREE_FEATURES, PRO_FEATURES } from '../lib/plan'

const PRESETS: number[][] = [[], [0], [5], [10], [15], [30], [60], [120], [1440], [1440, 60], [60, 15]]
const presetLabel = (p: number[]) => (p.length === 0 ? 'No reminder' : p.map((o) => offsetLabel(o).replace(' before', '')).join(' + ') + (p.length === 1 && p[0] === 0 ? '' : ' before'))

export default function SettingsPage() {
  const { mode } = useAuth()
  const actions = useActions()
  const prefs = useApp((s) => s.prefs)
  const integrations = useApp((s) => s.integrations)
  const plan = useApp((s) => s.plan)
  const planPreview = useApp((s) => s.planPreview)
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [open, setOpen] = useState<string | null>(null)
  const loc = useLocation()
  const zones = useMemo(() => {
    const z = listTimezones()
    return z.includes(prefs.timezone) ? z : [prefs.timezone, ...z]
  }, [prefs.timezone])

  useEffect(() => {
    if (loc.hash === '#pro') setOpen('pro')
    if (loc.hash === '#apps') document.getElementById('apps')?.scrollIntoView({ behavior: 'smooth' })
  }, [loc.hash])

  const toggle = (k: string) => setOpen((o) => (o === k ? null : k))
  const setDefault = (k: Kind | 'important', v: number[]) => actions.savePrefs({ defaults: { ...prefs.defaults, [k]: v } })
  const selectCls = 'tap max-w-[170px] cursor-pointer appearance-none truncate rounded-full bg-transparent min-h-10 py-1 pl-2 pr-1 text-right text-sm text-sub focus:outline-none'
  const connectedCount = integrations.filter((i) => i.status === 'connected').length

  return (
    <div className="space-y-6 lg:max-w-3xl">
      <PageHeader title="Settings" />

      <section id="apps" className="scroll-mt-6">
        <Heading>Connected applications</Heading>
        <Group>
          {EXTERNAL_PROVIDERS.map((p) => {
            const info = PROVIDERS[p]
            const row = integrations.find((i) => i.provider === p)
            const st = STATUS_TEXT[statusOf(p, row)]
            return (
              <Row key={p} icon={info.icon} tint={info.tint} logo={logoFor(p)} label={info.name} sub={info.category} to={`/apps/${p}`}>
                <span className={cx('text-sm', st.tone === 'success' ? 'text-success' : st.tone === 'warning' ? 'text-warning' : 'text-accent')}>{st.tone === 'neutral' ? 'Connect' : st.text}</span>
              </Row>
            )
          })}
        </Group>
        <Note>{connectedCount === 0 ? 'Nothing connected yet. Tap an app to connect it. You choose exactly what it can access.' : `${connectedCount} connected.`}</Note>
      </section>

      <section>
        <Heading>Reminders</Heading>
        <Group>
          <Row icon={Moon} tint="#6366f1" label="Quiet hours" sub={prefs.quiet_enabled ? `${prefs.quiet_start} to ${prefs.quiet_end}` : 'Pause alerts at night'}>
            <Switch checked={prefs.quiet_enabled} onChange={(v) => actions.savePrefs({ quiet_enabled: v })} label="Quiet hours" />
          </Row>
          {prefs.quiet_enabled && (
            <div className="flex items-center gap-3 px-4 py-3">
              <input type="time" aria-label="Quiet hours start" value={prefs.quiet_start} onChange={(e) => e.target.value && actions.savePrefs({ quiet_start: e.target.value })} className="min-h-10 flex-1 rounded-full bg-muted px-3 py-1 text-center text-sm" />
              <span className="text-sm text-sub">to</span>
              <input type="time" aria-label="Quiet hours end" value={prefs.quiet_end} onChange={(e) => e.target.value && actions.savePrefs({ quiet_end: e.target.value })} className="min-h-10 flex-1 rounded-full bg-muted px-3 py-1 text-center text-sm" />
            </div>
          )}
          <Row icon={Bell} tint="#f59e0b" label="Browser alerts" sub={perm === 'granted' ? 'On while Remindly is open' : perm === 'denied' ? 'Blocked in your browser settings' : perm === 'unsupported' ? "Not supported in this browser" : 'Get an alert when something is due'}>
            {perm === 'default' && (
              <Button size="sm" onClick={() => void Notification.requestPermission().then(setPerm)}>
                Turn on
              </Button>
            )}
            {perm === 'granted' && <Check size={18} className="text-success" />}
          </Row>
        </Group>
      </section>

      <section className="space-y-2.5">
        <Disclosure title="Default reminder times" summary="How early you're reminded" open={open === 'defaults'} onToggle={() => toggle('defaults')}>
          <div className="divide-y divide-line">
            {(['meeting', 'appointment', 'deadline', 'reminder', 'task', 'important'] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-3 py-1">
                <span className="text-[15px]">{k === 'important' ? 'Important events' : KIND_LABEL[k] + 's'}</span>
                <select aria-label={`Default reminder for ${k}`} className={selectCls} value={JSON.stringify(prefs.defaults[k])} onChange={(e) => setDefault(k, JSON.parse(e.target.value) as number[])}>
                  {PRESETS.map((p) => (
                    <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
                      {presetLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-sub">Applies to new items and to upcoming reminders that use the default.</p>
        </Disclosure>

        <Disclosure title="Alerts from my apps" summary="Choose what's worth an alert" open={open === 'work'} onToggle={() => toggle('work')}>
          <div className="divide-y divide-line">
            {(['assignment', 'task', 'announcement', 'file', 'meeting', 'mention'] as ActivityType[]).map((t) => (
              <div key={t} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[15px]">{ACTIVITY_LABEL[t]}s</span>
                <Switch checked={prefs.work_alerts?.[t] !== false} onChange={(v) => actions.savePrefs({ work_alerts: { ...prefs.work_alerts, [t]: v } })} label={`Alert for ${ACTIVITY_LABEL[t].toLowerCase()}s`} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-sub">Alerts appear while Remindly is open. Alerts with the app fully closed need push notifications, which arrive with the server in Stage 3.</p>
        </Disclosure>
      </section>

      <section>
        <Heading>Appearance</Heading>
        <Group>
          <Row icon={Globe} tint="#0ea5e9" label="Timezone">
            <select aria-label="Timezone" className={selectCls} value={prefs.timezone} onChange={(e) => actions.savePrefs({ timezone: e.target.value })}>
              {zones.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            <ChevronRight size={16} className="shrink-0 text-sub" />
          </Row>
          <div className="px-4 py-3.5">
            <p className="mb-2.5 flex items-center gap-3 text-[15px]">
              <IconTile icon={Palette} tint="#ec4899" tile="" size={32} /> Theme
            </p>
            <Segmented
              value={prefs.theme}
              onChange={(v) => actions.savePrefs({ theme: v })}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'System' },
              ]}
            />
          </div>
        </Group>
      </section>

      <section id="pro" className="scroll-mt-6">
        <Disclosure icon={Sparkles} title="Remindly Pro" summary={plan === 'pro' ? 'You have Pro' : 'You are on the Free plan'} open={open === 'pro'} onToggle={() => toggle('pro')}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <PlanList title="Free" items={FREE_FEATURES} />
              <PlanList title="Pro adds" items={PRO_FEATURES} />
            </div>
            {mode === 'device' ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3">
                <div>
                  <p className="text-sm font-medium">Try Pro on this device</p>
                  <p className="text-xs text-sub">A local preview, not a purchase.</p>
                </div>
                <Switch checked={planPreview} onChange={(v) => actions.setPlanPreview(v)} label="Try Pro on this device" />
              </div>
            ) : (
              <p className="rounded-2xl bg-muted px-4 py-3 text-xs text-sub">Billing is not connected in this build, so there is no checkout yet.</p>
            )}
          </div>
        </Disclosure>
      </section>

      <p className="px-2 text-center text-xs text-sub">
        Account, sync and data are in <Link to="/profile" className="font-medium text-accent">Profile</Link>.
      </p>
    </div>
  )
}

function PlanList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-sub">{title}</p>
      <ul className="space-y-1.5 text-[13px]">
        {items.map((i) => (
          <li key={i} className="flex items-start gap-2">
            <Check size={14} className="mt-0.5 shrink-0 text-success" />
            {i}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 px-2 text-[13px] font-medium text-sub">{children}</h2>
}
function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 px-3 text-xs text-sub">{children}</p>
}
function Group({ children }: { children: React.ReactNode }) {
  return <Card className="divide-y divide-line overflow-hidden">{children}</Card>
}

function Row({ icon: Icon, tint, label, sub, to, logo, avatar, children }: { icon: LucideIcon; tint: string; label: string; sub?: string; to?: string; logo?: string; avatar?: string; children?: React.ReactNode }) {
  const inner = (
    <>
      {avatar ? (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-[15px] font-semibold text-bg">{avatar}</span>
      ) : (
        <IconTile icon={Icon} tint={tint} tile="" size={34} logo={logo} />
      )}
      <div className="min-w-0 flex-1">
        <p className="whitespace-nowrap text-[15px]">{label}</p>
        {sub && <p className="text-xs text-sub">{sub}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
      {to && <ChevronRight size={16} className="shrink-0 text-sub" />}
    </>
  )
  const cls = 'flex items-center gap-3 px-4 py-3.5'
  return to ? (
    <Link to={to} className={cls + ' tap hover:bg-muted/50'}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}
