import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Check, ChevronRight, Clock, Globe, LogOut, Moon, Palette, RefreshCw, Shield, Sparkles, Trash2, User as UserIcon } from 'lucide-react'
import { useActions, useApp, useNow, useStore, useUi } from '../state/app'
import { useAuth } from '../state/auth'
import { Button, Card, Confirm, IconTile, PageHeader, Segmented, Switch, cx } from '../components/ui'
import { STATUS_TEXT, statusOf } from '../components/AppCard'
import { EXTERNAL_PROVIDERS, PROVIDERS, logoFor } from '../lib/providers'
import { agoShort, listTimezones, offsetLabel } from '../lib/time'
import type { LucideIcon } from 'lucide-react'
import { KIND_LABEL } from '../types'
import type { Kind } from '../types'
import { FREE_FEATURES, PRO_FEATURES } from '../lib/plan'
import { ACTIVITY_LABEL } from '../types'
import type { ActivityType } from '../types'

const PRESETS: number[][] = [[], [0], [5], [10], [15], [30], [60], [120], [1440], [1440, 60], [60, 15]]
const presetLabel = (p: number[]) => (p.length === 0 ? 'No reminder' : p.map((o) => offsetLabel(o).replace(' before', '')).join(' + ') + (p.length === 1 && p[0] === 0 ? '' : ' before'))

export default function SettingsPage() {
  const { user, mode, signOut, deleteAccount } = useAuth()
  const store = useStore()
  const actions = useActions()
  const { toast } = useUi()
  const now = useNow()
  const prefs = useApp((s) => s.prefs)
  const integrations = useApp((s) => s.integrations)
  const lastSynced = useApp((s) => s.lastSynced)
  const syncing = useApp((s) => s.syncing)
  const online = useApp((s) => s.online)
  const pending = useApp((s) => s.pending)
  const plan = useApp((s) => s.plan)
  const planPreview = useApp((s) => s.planPreview)
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const loc = useLocation()
  const zones = useMemo(() => {
    const z = listTimezones()
    return z.includes(prefs.timezone) ? z : [prefs.timezone, ...z]
  }, [prefs.timezone])

  useEffect(() => {
    if (loc.hash === '#apps') document.getElementById('apps')?.scrollIntoView({ behavior: 'smooth' })
    if (loc.hash === '#pro') document.getElementById('pro')?.scrollIntoView({ behavior: 'smooth' })
  }, [loc.hash])

  const setDefault = (k: Kind | 'important', v: number[]) => actions.savePrefs({ defaults: { ...prefs.defaults, [k]: v } })

  const doDelete = async () => {
    setDeleting(true)
    const err = await deleteAccount()
    setDeleting(false)
    if (err) {
      toast(err, 'error')
      setConfirmDel(false)
      return
    }
    store.actions.wipeLocal()
  }

  const selectCls = 'tap max-w-[150px] cursor-pointer appearance-none truncate rounded-full bg-transparent min-h-10 py-1 pl-2 pr-1 text-right text-sm text-sub focus:outline-none'
  return (
    <div className="space-y-6 lg:max-w-3xl">
      <PageHeader title="Settings" />

      <Group>
        <Row icon={UserIcon} tint="#3b82f6" avatar={(user?.name ?? '?').trim().slice(0, 1).toUpperCase() || '?'} label={user?.name ?? 'You'} sub={user?.email ?? 'On this device'}>
          <Button size="sm" icon={LogOut} onClick={() => void signOut()}>
            {mode === 'device' ? 'Switch user' : 'Sign out'}
          </Button>
        </Row>
      </Group>

      <section id="apps" className="scroll-mt-6 space-y-5">
        {(['Meetings', 'Calendar & mail', 'School', 'Work & tasks'] as const).map((cat) => (
          <div key={cat}>
            <Heading>{cat}</Heading>
            <Group>
              {EXTERNAL_PROVIDERS.filter((p) => PROVIDERS[p].category === cat).map((p) => {
                const info = PROVIDERS[p]
                const row = integrations.find((i) => i.provider === p)
                const st = STATUS_TEXT[statusOf(p, row)]
                return (
                  <Row key={p} icon={info.icon} tint={info.tint} logo={logoFor(p)} label={info.name} to={`/apps/${p}`}>
                    <span className={cx('text-sm', st.tone === 'success' ? 'text-success' : st.tone === 'warning' ? 'text-warning' : 'text-accent')}>{st.tone === 'neutral' ? 'Connect' : st.text}</span>
                  </Row>
                )
              })}
            </Group>
          </div>
        ))}
      </section>

      <section>
        <Heading>Default reminders</Heading>
        <Group>
          {(['meeting', 'appointment', 'deadline', 'reminder', 'task', 'important'] as const).map((k) => (
            <Row key={k} icon={Bell} tint="#8b5cf6" label={k === 'important' ? 'Important events' : KIND_LABEL[k] + 's'}>
              <select aria-label={`Default reminder for ${k}`} className={selectCls} value={JSON.stringify(prefs.defaults[k])} onChange={(e) => setDefault(k, JSON.parse(e.target.value) as number[])}>
                {PRESETS.map((p) => (
                  <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
                    {presetLabel(p)}
                  </option>
                ))}
              </select>
              <ChevronRight size={16} className="shrink-0 text-sub" />
            </Row>
          ))}
        </Group>
        <Note>Applies to new items. Changing a default also updates upcoming reminders that use it.</Note>
      </section>

      <section>
        <Heading>Quiet hours</Heading>
        <Group>
          <Row icon={Moon} tint="#6366f1" label="Pause alerts at night" sub="Reminders inside quiet hours arrive when they end.">
            <Switch checked={prefs.quiet_enabled} onChange={(v) => actions.savePrefs({ quiet_enabled: v })} label="Quiet hours" />
          </Row>
          {prefs.quiet_enabled && (
            <>
              <Row icon={Clock} tint="#6366f1" label="From">
                <input type="time" aria-label="Quiet hours start" value={prefs.quiet_start} onChange={(e) => e.target.value && actions.savePrefs({ quiet_start: e.target.value })} className="min-h-10 rounded-full bg-muted px-3 py-1 text-sm" />
              </Row>
              <Row icon={Clock} tint="#6366f1" label="Until">
                <input type="time" aria-label="Quiet hours end" value={prefs.quiet_end} onChange={(e) => e.target.value && actions.savePrefs({ quiet_end: e.target.value })} className="min-h-10 rounded-full bg-muted px-3 py-1 text-sm" />
              </Row>
            </>
          )}
        </Group>
      </section>

      <section id="pro" className="scroll-mt-6">
        <Heading>Remindly Pro</Heading>
        <Card className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <IconTile icon={Sparkles} tint="#6366f1" tile="" size={34} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{plan === 'pro' ? 'You have Remindly Pro' : 'You are on the Free plan'}</p>
              <p className="text-xs text-sub">Reminders are just as reliable on Free.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <PlanList title="Free" items={FREE_FEATURES} />
            <PlanList title="Pro adds" items={PRO_FEATURES} />
          </div>
          {mode === 'device' ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3">
              <div>
                <p className="text-sm font-medium">Try Pro on this device</p>
                <p className="text-xs text-sub">A local preview so you can try the features. It is not a purchase.</p>
              </div>
              <Switch checked={planPreview} onChange={(v) => actions.setPlanPreview(v)} label="Try Pro on this device" />
            </div>
          ) : (
            <p className="rounded-2xl bg-muted px-4 py-3 text-xs text-sub">Billing is not connected in this build, so there is no checkout yet. Pro turns on from your account's subscription, which only the server can change.</p>
          )}
        </Card>
      </section>

      <section>
        <Heading>Alerts</Heading>
        <Group>
          <Row icon={Bell} tint="#f59e0b" label="Browser alerts" sub={perm === 'granted' ? 'On while Remindly is open in a tab' : perm === 'denied' ? 'Blocked in your browser settings' : perm === 'unsupported' ? "This browser doesn't support them" : 'Get a system alert when a reminder is due'}>
            {perm === 'default' && (
              <Button size="sm" onClick={() => void Notification.requestPermission().then(setPerm)}>
                Turn on
              </Button>
            )}
            {perm === 'granted' && <Check size={18} className="text-success" />}
          </Row>
        </Group>
        <h3 className="mb-2 mt-4 px-2 text-[13px] font-medium text-sub">Alert me about</h3>
        <Group>
          {(['assignment', 'task', 'announcement', 'file', 'meeting', 'mention'] as ActivityType[]).map((t) => (
            <div key={t} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px]">{ACTIVITY_LABEL[t]}s from my apps</span>
              <Switch checked={prefs.work_alerts?.[t] !== false} onChange={(v) => actions.savePrefs({ work_alerts: { ...prefs.work_alerts, [t]: v } })} label={`Alert for ${ACTIVITY_LABEL[t].toLowerCase()}s`} />
            </div>
          ))}
        </Group>
        <Note>Alerts appear while Remindly is open, including in a background tab. Alerts when the app is fully closed need push notifications, which arrive with the server in Stage 3.</Note>
      </section>

      <section>
        <Heading>Time and appearance</Heading>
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
        <Note>Times are stored in UTC and shown in your timezone.</Note>
      </section>

      <section>
        <Heading>Synchronization</Heading>
        <Group>
          <Row
            icon={RefreshCw}
            tint="#1f9d6b"
            label={mode === 'supabase' ? (online ? (syncing ? 'Syncing…' : 'Up to date') : 'Offline') : 'This device only'}
            sub={mode === 'supabase' ? `Last synced ${agoShort(lastSynced, now)}${pending ? ` · ${pending} change${pending === 1 ? '' : 's'} waiting` : ''}` : 'Add Supabase keys to sync across devices.'}
          >
            {mode === 'supabase' && (
              <Button size="sm" loading={syncing} onClick={() => void actions.refresh()}>
                Sync now
              </Button>
            )}
          </Row>
        </Group>
      </section>

      <section>
        <Heading>Privacy and permissions</Heading>
        <Card className="space-y-2 p-4 text-sm text-sub">
          <p className="flex items-start gap-3">
            <IconTile icon={Shield} tint="#6366f1" tile="" size={32} />
            <span>
              This app only stores what you create here{mode === 'supabase' ? ', in your private account protected by row-level security' : ', in this browser'}. No external application is connected, so no calendar, email or task data has been requested or read. When you connect one, you approve exactly which permissions it gets and can disconnect any time.
            </span>
          </p>
        </Card>
      </section>

      <Group>
        <Row icon={Trash2} tint="#dc5a5a" label="Delete account" sub="Permanently removes your account and all data.">
          <Button variant="danger" size="sm" onClick={() => setConfirmDel(true)}>
            Delete
          </Button>
        </Row>
      </Group>

      <Confirm open={confirmDel} title="Delete your account?" body="This permanently deletes your account and every reminder, event and setting. This can't be undone." confirmLabel={deleting ? 'Deleting…' : 'Delete everything'} onCancel={() => setConfirmDel(false)} onConfirm={() => void doDelete()} />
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
