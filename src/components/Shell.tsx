import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { CalendarDays, CloudOff, Home, Inbox, Plus, RefreshCw, Search, Settings, Sparkles } from 'lucide-react'
import { useApp, useUi } from '../state/app'
import { useAuth } from '../state/auth'
import { CreateSheet } from './CreateSheet'
import { Panels } from './Panels'
import { cx } from './ui'
import brand from '../assets/brand.png'

const TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/notifications', label: 'Inbox', icon: Inbox },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Shell() {
  const { openCreate, openSearch, openAssistant, toasts } = useUi()
  const { user } = useAuth()
  const online = useApp((s) => s.online)
  const pending = useApp((s) => s.pending)
  const active = useApp((s) => s.notifications.filter((n) => n.status === 'active').length)
  const loc = useLocation()

  const badge = (to: string) => (to === '/notifications' ? active : 0)

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1360px]">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col px-3 py-5 md:flex">
        <div className="mb-6 flex items-center gap-2 px-3">
          <img src={brand} alt="" className="size-7 object-contain" />
          <span className="text-[15px] font-semibold tracking-tight">Remindly</span>
        </div>
        <nav className="flex flex-col gap-1">
          {TABS.slice(0, 2).map((t) => sideLink(t, 0))}
          <button onClick={() => openCreate()} className="tap my-1 flex items-center gap-3 rounded-full bg-ink px-3.5 py-2 text-sm font-medium text-bg hover:opacity-85">
            <Plus size={19} strokeWidth={2.2} /> Create
          </button>
          <button onClick={openSearch} className="tap flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium text-sub hover:bg-muted/60 hover:text-ink">
            <Search size={19} strokeWidth={1.9} /> Search
          </button>
          <button onClick={openAssistant} className="tap flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium text-sub hover:bg-muted/60 hover:text-ink">
            <Sparkles size={19} strokeWidth={1.9} /> Assistant
          </button>
          {TABS.slice(2).map((t) => sideLink(t, badge(t.to)))}
        </nav>
        <NavLink to="/profile" className="tap mt-auto flex items-center gap-3 rounded-full px-3 py-2 hover:bg-muted/60">
          <span className="grid size-9 place-items-center rounded-full border border-line bg-surface text-sm font-semibold">{(user?.name ?? '?').slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user?.name}</span>
            <span className="block truncate text-xs text-sub">{online ? (pending ? 'Saving…' : 'Up to date') : 'Offline'}</span>
          </span>
        </NavLink>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-[calc(132px+env(safe-area-inset-bottom))] pt-[max(env(safe-area-inset-top),20px)] md:px-8 md:pb-12 md:pt-8 lg:px-12">
        {!online && (
          <div className="anim-fade mb-4 flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[13px] shadow-card">
            <CloudOff size={15} className="shrink-0 text-warning" />
            <span>
              You're offline. Showing saved information{pending > 0 ? ` — ${pending} change${pending === 1 ? '' : 's'} will sync when you're back online` : ''}.
            </span>
          </div>
        )}
        {online && pending > 0 && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-muted px-3.5 py-2.5 text-[13px] text-sub">
            <RefreshCw size={14} className="animate-spin" /> Saving {pending} change{pending === 1 ? '' : 's'}…
          </div>
        )}
        <div key={loc.pathname} className="anim-fade">
          <Outlet />
        </div>
      </main>

      {/* mobile: floating glass pill */}
      <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-[max(env(safe-area-inset-bottom),12px)] z-40 flex justify-center px-5 md:hidden">
        <div className="pointer-events-auto grid h-[64px] w-full max-w-[400px] grid-cols-4 items-center rounded-full border border-white/60 bg-white/40 px-2 shadow-[0_8px_30px_rgba(30,40,80,0.12),inset_0_0_14px_rgba(255,255,255,0.35)] backdrop-blur-3xl backdrop-brightness-110 backdrop-saturate-200 dark:border-white/15 dark:bg-white/5">
          {TABS.map((t) => tabLink(t, badge(t.to)))}
        </div>
      </nav>

      {/* mobile: add-reminder button, bottom right above the nav */}
      <button
        onClick={() => openCreate()}
        aria-label="Add reminder"
        className="tap fixed right-5 bottom-[calc(max(env(safe-area-inset-bottom),12px)+76px)] z-40 flex h-12 items-center gap-1.5 rounded-full bg-ink pl-3.5 pr-4 text-sm font-medium text-bg shadow-[0_8px_22px_rgba(0,0,0,0.25)] active:scale-95 md:hidden"
      >
        <Plus size={18} strokeWidth={2.4} /> Reminder
      </button>

      <CreateSheet />
      <Panels />

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(144px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 md:bottom-8" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('anim-sheet rounded-full px-4 py-2 text-sm font-medium shadow-lg', t.kind === 'error' ? 'bg-error text-white' : 'bg-ink text-bg')}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  )
}

function sideLink({ to, label, icon: Icon }: (typeof TABS)[number], count: number) {
  return (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx('tap flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium', isActive ? 'bg-muted text-ink' : 'text-sub hover:bg-muted/60 hover:text-ink')
      }
    >
      <Icon size={19} strokeWidth={1.9} />
      <span className="flex-1">{label}</span>
      {count > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-error px-1.5 text-[11px] font-semibold leading-5 text-white">{count}</span>}
    </NavLink>
  )
}

function tabLink({ to, label, icon: Icon }: (typeof TABS)[number], count: number) {
  return (
    <NavLink key={to} to={to} end={to === '/'} aria-label={label} className="tap grid h-[56px] place-items-center rounded-full">
      {({ isActive }) => (
        <span className={cx('relative flex flex-col items-center gap-0.5', isActive ? 'text-ink' : 'text-sub')}>
          <Icon size={22} strokeWidth={isActive ? 2.3 : 1.8} />
          <span className={cx('text-[10.5px] leading-none', isActive ? 'font-semibold' : 'font-medium')}>{label}</span>
          {count > 0 && <span className="absolute -right-1.5 -top-0.5 size-2.5 rounded-full bg-error ring-2 ring-bg" />}
        </span>
      )}
    </NavLink>
  )
}
