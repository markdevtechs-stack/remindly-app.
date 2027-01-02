import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'
import { useActions, useApp } from '../state/app'
import { useAuth } from '../state/auth'
import { Card, CircleBtn, PageHeader, Switch, cx } from '../components/ui'
import { FREE_FEATURES, PRO_FEATURES } from '../lib/plan'
import { proPreviewAllowed, setDevTools } from '../lib/features'

// Display prices only. Billing is not connected, so nothing here can charge anyone.
const PRICE = { month: { amount: '$4.99', per: 'per month', note: 'Billed monthly' }, year: { amount: '$39.99', per: 'per year', note: 'Just $3.33 a month. Save 33%' } } as const

export default function PlanPage() {
  const { mode } = useAuth()
  const actions = useActions()
  const plan = useApp((s) => s.plan)
  const preview = useApp((s) => s.planPreview)
  const [cycle, setCycle] = useState<'month' | 'year'>('year')
  const price = PRICE[cycle]
  const [params] = useSearchParams()
  const [dev, setDev] = useState(proPreviewAllowed())
  const taps = useRef(0)
  useEffect(() => {
    const q = params.get('dev')
    if (q === '1') { setDevTools(true); setDev(true) }
    if (q === '0') { setDevTools(false); setDev(false); actions.setPlanPreview(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])
  // tapping the page title five times turns developer mode on, for phones where typing a link is awkward
  const titleTap = () => {
    taps.current += 1
    window.setTimeout(() => { taps.current = Math.max(0, taps.current - 1) }, 2500)
    if (taps.current >= 5) { taps.current = 0; setDevTools(true); setDev(true) }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div onClick={titleTap}>
      <PageHeader
        title="Plan"
        left={
          <Link to="/profile" aria-label="Back to profile" className="md:hidden">
            <CircleBtn tabIndex={-1}>
              <ChevronLeft size={22} strokeWidth={1.8} />
            </CircleBtn>
          </Link>
        }
      />
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="tablist" aria-label="Billing period">
        {(['month', 'year'] as const).map((c) => (
          <button key={c} role="tab" aria-selected={cycle === c} onClick={() => setCycle(c)} className={cx('tap h-10 rounded-full text-sm font-medium transition', cycle === c ? 'bg-surface shadow-card' : 'text-sub')}>
            {c === 'month' ? 'Monthly' : 'Yearly'}
            {c === 'year' && <span className="ml-1.5 text-xs text-success">-33%</span>}
          </button>
        ))}
      </div>

      <Card className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-sub">Free</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">$0</p>
          </div>
          {plan !== 'pro' && <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">Current plan</span>}
        </div>
        <Features items={FREE_FEATURES} />
      </Card>

      <Card className="border-ink p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-sub">Remindly Pro</p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tracking-tight">{price.amount}</span>
              <span className="text-sm text-sub">{price.per}</span>
            </p>
            <p className="mt-0.5 text-xs text-sub">{price.note}</p>
          </div>
          {plan === 'pro' && <span className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-bg">Current plan</span>}
        </div>
        <p className="mt-4 text-xs font-medium text-sub">Everything in Free, plus</p>
        <Features items={PRO_FEATURES} />
      </Card>

      {mode === 'device' || dev ? (
        <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3.5 shadow-card">
          <div>
            <p className="text-sm font-medium">Try Pro on this device</p>
            <p className="text-xs text-sub">Developer preview on this device only. Nothing is charged.{mode !== 'device' && <> <button className="underline" onClick={() => { setDevTools(false); setDev(false); actions.setPlanPreview(false) }}>Turn off developer mode</button></>}</p>
          </div>
          <Switch checked={preview} onChange={(v) => actions.setPlanPreview(v)} label="Try Pro on this device" />
        </div>
      ) : (
        <p className="rounded-2xl bg-muted px-4 py-3 text-center text-xs text-sub">Checkout is not connected yet, so you can't subscribe in this build.</p>
      )}
    </div>
  )
}

function Features({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-2 text-[14px]">
      {items.map((i) => (
        <li key={i} className="flex items-start gap-2.5">
          <Check size={16} className="mt-0.5 shrink-0 text-success" />
          {i}
        </li>
      ))}
    </ul>
  )
}
