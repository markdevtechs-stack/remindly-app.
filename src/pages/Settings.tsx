import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronDown, ChevronLeft, ChevronRight, Moon, Palette } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { useActions, useApp, useStore, useUi } from '../state/app'
import { useAuth } from '../state/auth'
import { Button, Card, CircleBtn, Confirm, Disclosure, Expand, IconTile, PageHeader, Segmented, Switch, cx } from '../components/ui'
import { STATUS_TEXT, statusOf } from '../components/AppCard'
import { EXTERNAL_PROVIDERS, PROVIDERS, logoFor } from '../lib/providers'
import { OFFSET_CHOICES, offsetLabel } from '../lib/time'
import { KIND_LABEL, ACTIVITY_LABEL } from '../types'
import type { ActivityType, Kind, ProviderId } from '../types'

const STACK: ProviderId[] = ['google_classroom', 'teams', 'google_calendar', 'outlook', 'gmail']
const timeLabel = (o: number) => (o === 0 ? 'Starts now' : o === 1440 ? '1 day before' : o < 0 ? 'If missed' : offsetLabel(o))
const summarize = (v: number[]) => (v.length === 0 ? 'No reminder' : [...v].sort((a, b) => b - a).map((o) => timeLabel(o).replace(' before', '')).join(', '))

function KindTimes({ label, value, onChange }: { label: string; value: number[]; onChange: (v: number[]) => void }) {
  const [open, setOpen] = useState(false)
  const toggle = (o: number) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
  return (
    <div className="py-1">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span className="text-[15px]">{label}</span>
        <span className="flex min-w-0 items-center gap-1 text-sm text-sub">
          <span className="truncate">{summarize(value)}</span>
          <ChevronRight size={15} className={cx('shrink-0 transition-transform', open && 'rotate-90')} />
        </span>
      </button>
      {open && (
        <div className="anim-fade flex flex-wrap gap-1.5 pb-2.5 pt-1">
          {OFFSET_CHOICES.map((o) => (
            <button key={o} type="button" aria-pressed={value.includes(o)} onClick={() => toggle(o)} className={cx('tap rounded-full border px-3 py-1.5 text-[13px]', value.includes(o) ? 'border-ink bg-ink font-medium text-bg' : 'border-line bg-surface text-sub')}>
              {timeLabel(o)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function SettingsPage() {
  const actions = useActions()
  const store = useStore()
  const { toast } = useUi()
  const { deleteAccount } = useAuth()
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
  const prefs = useApp((s) => s.prefs)
  const integrations = useApp((s) => s.integrations)
  const [open, setOpen] = useState<string | null>(null)
  const loc = useLocation()

  useEffect(() => {
    if (loc.hash === '#apps') {
      setOpen('apps')
      setTimeout(() => document.getElementById('apps')?.scrollIntoView({ behavior: 'smooth' }), 60)
    }
  }, [loc.hash])

  const toggle = (k: string) => setOpen((o) => (o === k ? null : k))
  const setDefault = (k: Kind | 'important', v: number[]) => actions.savePrefs({ defaults: { ...prefs.defaults, [k]: v } })
  const connectedCount = integrations.filter((i) => i.status === 'connected').length

  return (
    <div className="space-y-6 lg:max-w-3xl">
      <PageHeader
        title="Settings"
        left={
          <Link to="/profile" aria-label="Back to profile" className="md:hidden">
            <CircleBtn tabIndex={-1}>
              <ChevronLeft size={22} strokeWidth={1.8} />
            </CircleBtn>
          </Link>
        }
      />

      <section id="apps" className="scroll-mt-6">
        <Heading>Connected applications</Heading>
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <button onClick={() => toggle('apps')} aria-expanded={open === 'apps'} aria-label={`Connected applications, ${connectedCount === 0 ? 'nothing connected yet' : connectedCount + ' connected'}`} className="tap flex w-full items-center gap-3 px-4 py-4 text-left">
            <span className="flex min-w-0 flex-1 items-center" aria-hidden>
              {STACK.map((p, i) => (
                <span key={p} className="grid size-11 shrink-0 place-items-center rounded-[14px] border border-line bg-white shadow-sm" style={{ marginLeft: i === 0 ? 0 : -5, zIndex: 10 - i }}>
                  {logoFor(p) ? <img src={logoFor(p)} alt="" className="size-7 object-contain" /> : <IconTile icon={PROVIDERS[p].icon} tint={PROVIDERS[p].tint} tile="" size={26} />}
                </span>
              ))}
              {EXTERNAL_PROVIDERS.length > STACK.length && <span className="ml-2 text-sm font-medium text-sub">+{EXTERNAL_PROVIDERS.length - STACK.length}</span>}
            </span>
            <ChevronDown size={20} className={cx('shrink-0 text-sub transition-transform duration-300', open === 'apps' && 'rotate-180')} />
          </button>
          <Expand open={open === 'apps'}>
            <div className="divide-y divide-line border-t border-line">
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
            </div>
            <p className="px-4 pb-3.5 pt-2.5 text-xs text-sub">{connectedCount === 0 ? "Nothing connected yet. " : `${connectedCount} connected. `}You choose exactly what each app can access.</p>
          </Expand>
        </div>
      </section>

      <section>
        <Heading>Reminders</Heading>
        <Group>
          <Row plain icon={Moon} tint="#6366f1" label="Quiet hours" sub={prefs.quiet_enabled ? `${prefs.quiet_start} to ${prefs.quiet_end}` : 'Pause alerts at night'}>
            <Switch checked={prefs.quiet_enabled} onChange={(v) => actions.savePrefs({ quiet_enabled: v })} label="Quiet hours" />
          </Row>
          {prefs.quiet_enabled && (
            <div className="flex items-center gap-3 px-4 py-3">
              <input type="time" aria-label="Quiet hours start" value={prefs.quiet_start} onChange={(e) => e.target.value && actions.savePrefs({ quiet_start: e.target.value })} className="min-h-10 flex-1 rounded-full bg-muted px-3 py-1 text-center text-sm" />
              <span className="text-sm text-sub">to</span>
              <input type="time" aria-label="Quiet hours end" value={prefs.quiet_end} onChange={(e) => e.target.value && actions.savePrefs({ quiet_end: e.target.value })} className="min-h-10 flex-1 rounded-full bg-muted px-3 py-1 text-center text-sm" />
            </div>
          )}
        </Group>
      </section>

      <section className="space-y-2.5">
        <Disclosure title="Default reminder times" summary="How early you're reminded" open={open === 'defaults'} onToggle={() => toggle('defaults')}>
          <div className="divide-y divide-line">
            {(['meeting', 'appointment', 'deadline', 'reminder', 'task', 'important'] as const).map((k) => (
              <KindTimes key={k} label={k === 'important' ? 'Important events' : KIND_LABEL[k] + 's'} value={prefs.defaults[k]} onChange={(v) => setDefault(k, v)} />
            ))}
          </div>
          <p className="mt-2 text-xs text-sub">Pick as many as you like. "If missed" alerts you 10 minutes after the time if it isn't marked done. Applies to new items and to upcoming reminders that use the default.</p>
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
        <Disclosure title="Appearance" summary={{ light: 'Light', dark: 'Dark', system: 'Match my device' }[prefs.theme]} icon={Palette} open={open === 'theme'} onToggle={() => toggle('theme')}>
          <Segmented
            value={prefs.theme}
            onChange={(v) => actions.savePrefs({ theme: v })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
          />
        </Disclosure>
      </section>

      <section>
        <Heading>Data</Heading>
        <Button variant="danger" className="w-full" icon={Trash2} onClick={() => setConfirmDel(true)}>
          Delete account and data
        </Button>
      </section>

      <Confirm open={confirmDel} title="Delete your account?" body="This permanently deletes your account and every reminder, event and setting. This can't be undone." confirmLabel={deleting ? 'Deleting…' : 'Delete everything'} onCancel={() => setConfirmDel(false)} onConfirm={() => void doDelete()} />
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 px-2 text-[13px] font-medium text-sub">{children}</h2>
}
function Group({ children }: { children: React.ReactNode }) {
  return <Card className="divide-y divide-line overflow-hidden">{children}</Card>
}

function Row({ icon: Icon, tint, label, sub, to, logo, avatar, plain, children }: { icon: LucideIcon; tint: string; label: string; sub?: string; to?: string; logo?: string; avatar?: string; plain?: boolean; children?: React.ReactNode }) {
  const inner = (
    <>
      {avatar ? (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-[15px] font-semibold text-bg">{avatar}</span>
      ) : plain ? (
        <span aria-hidden className="grid size-[34px] shrink-0 place-items-center">
          <Icon size={22} strokeWidth={1.7} className="text-sub" />
        </span>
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
