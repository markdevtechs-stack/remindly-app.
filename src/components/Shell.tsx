import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Bell, CalendarDays, CloudOff, Home, Inbox, Plus, RefreshCw, Search, Settings, Sparkles } from 'lucide-react'
import { useApp, useUi } from '../state/app'
import { useAuth } from '../state/auth'
import { CreateSheet } from './CreateSheet'
import { Panels } from './Panels'
import { cx } from './ui'
import brand from '../assets/brand.png'
import { Avatar } from './Avatar'

const TABS = [
  { to: '/', label: 'Home', icon: Home, filled: HomeFilled },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays, filled: CalendarFilled },
  { to: '/notifications', label: 'Inbox', icon: Inbox, filled: InboxFilled },
  { to: '/profile', label: 'Profile', icon: Settings, filled: SettingsFilled },
]
const SIDE_TAIL = [TABS[2], { to: '/settings', label: 'Settings', icon: Settings, filled: SettingsFilled }]

export function Shell() {
  const { openCreate, openSearch, openAssistant, toasts } = useUi()
  const { user } = useAuth()
  const online = useApp((s) => s.online)
  const pending = useApp((s) => s.pending)
  const active = useApp((s) => s.notifications.filter((n) => n.status === 'active').length)
  const loc = useLocation()
  const tabIndex = TABS.findIndex((t) => (t.to === '/' ? loc.pathname === '/' : t.to === '/profile' ? /^\/(profile|settings|apps)/.test(loc.pathname) : loc.pathname.startsWith(t.to)))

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
          {sideLink({ to: '/reminders', label: 'My reminders', icon: Bell, filled: HomeFilled }, 0)}
          <button onClick={() => openCreate()} className="tap my-1 flex items-center gap-3 rounded-full bg-ink px-3.5 py-2 text-sm font-medium text-bg hover:opacity-85">
            <Plus size={19} strokeWidth={2.2} /> Create
          </button>
          <button onClick={openSearch} className="tap flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium text-sub hover:bg-muted/60 hover:text-ink">
            <Search size={19} strokeWidth={1.9} /> Search
          </button>
          <button onClick={openAssistant} className="tap flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium text-sub hover:bg-muted/60 hover:text-ink">
            <Sparkles size={19} strokeWidth={1.9} /> Assistant
          </button>
          {SIDE_TAIL.map((t) => sideLink(t, badge(t.to)))}
        </nav>
        <NavLink to="/profile" className="tap mt-auto flex items-center gap-3 rounded-full px-3 py-2 hover:bg-muted/60">
          <Avatar size={36} />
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
        <div className="pointer-events-auto relative grid h-[64px] w-full max-w-[400px] grid-cols-4 items-center rounded-full border border-ink/20 bg-surface/50 px-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.08)] backdrop-blur-2xl backdrop-saturate-150">
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-[6px] left-1.5 top-[6px] w-[calc((100%-12px)/4)] rounded-full bg-ink/[0.08] transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.32,1.25,0.4,1)]"
            style={{ transform: `translateX(${Math.max(tabIndex, 0) * 100}%)`, opacity: tabIndex < 0 ? 0 : 1 }}
          />
          {TABS.map((t) => tabLink(t, badge(t.to)))}
        </div>
      </nav>

      {/* mobile: add-reminder button, bottom right above the nav */}
      {loc.pathname === '/' && (
      <button
        onClick={() => openCreate()}
        aria-label="Add reminder"
        className="tap fixed right-5 bottom-[calc(max(env(safe-area-inset-bottom),12px)+76px)] z-40 flex h-12 items-center gap-1.5 rounded-full bg-ink pl-3.5 pr-4 text-sm font-medium text-bg shadow-[0_8px_22px_rgba(0,0,0,0.25)] active:scale-95 md:hidden"
      >
        <Plus size={18} strokeWidth={2} /> Reminder
      </button>
      )}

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

const svgProps = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true } as const
function HomeFilled() {
  return (
    <svg {...svgProps}>
      <path d="M11.3 2.5a1 1 0 0 1 1.4 0l8.3 7.3a1.5 1.5 0 0 1 .5 1.1V20a1.5 1.5 0 0 1-1.5 1.5H15V15a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6.5H4.5A1.5 1.5 0 0 1 3 20v-9.1a1.5 1.5 0 0 1 .5-1.1z" />
    </svg>
  )
}
function CalendarFilled() {
  return (
    <svg {...svgProps}>
      <path d="M8 2.5a1 1 0 0 1 1 1V5h6V3.5a1 1 0 1 1 2 0V5h1a3 3 0 0 1 3 3v10.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h1V3.5a1 1 0 0 1 1-1z" />
      <path d="M3 10h18" stroke="var(--bg)" strokeWidth="1.5" />
    </svg>
  )
}
function InboxFilled() {
  return (
    <svg {...svgProps}>
      <path d="M6.4 4h11.2a2 2 0 0 1 1.9 1.4l2.3 6.5c.1.3.2.6.2.9V18a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-5.2c0-.3.1-.6.2-.9l2.3-6.5A2 2 0 0 1 6.4 4z" />
      <path d="M2.2 12.5H8a1 1 0 0 1 .9.6l.5 1a1 1 0 0 0 .9.6h3.4a1 1 0 0 0 .9-.6l.5-1a1 1 0 0 1 .9-.6h5.8" stroke="var(--bg)" strokeWidth="1.5" fill="none" />
    </svg>
  )
}
function SettingsFilled() {
  return (
    <svg {...svgProps}>
      <path d="M12 1.8c.7 0 1.3.5 1.5 1.2l.3 1.2c.5.2 1 .4 1.4.7l1.2-.4c.7-.2 1.4 0 1.8.6l1.1 1.9c.4.6.2 1.4-.3 1.9l-.9.8c.1.5.1 1 0 1.5l.9.8c.5.5.7 1.3.3 1.9l-1.1 1.9c-.4.6-1.1.8-1.8.6l-1.2-.4c-.4.3-.9.5-1.4.7l-.3 1.2c-.2.7-.8 1.2-1.5 1.2h-2.2c-.7 0-1.3-.5-1.5-1.2l-.3-1.2c-.5-.2-1-.4-1.4-.7l-1.2.4c-.7.2-1.4 0-1.8-.6l-1.1-1.9c-.4-.6-.2-1.4.3-1.9l.9-.8a5 5 0 0 1 0-1.5l-.9-.8c-.5-.5-.7-1.3-.3-1.9l1.1-1.9c.4-.6 1.1-.8 1.8-.6l1.2.4c.4-.3.9-.5 1.4-.7l.3-1.2c.2-.7.8-1.2 1.5-1.2z" />
      <circle cx="12" cy="12" r="3" fill="var(--bg)" />
    </svg>
  )
}

function tabLink({ to, label, icon: Icon, filled: Filled }: (typeof TABS)[number], count: number) {
  return (
    <NavLink key={to} to={to} end={to === '/'} aria-label={label} className="tap relative z-10 grid h-[56px] place-items-center" {...(to === '/profile' ? { isActive: (_m: unknown, l: { pathname: string }) => /^\/(profile|settings|apps)/.test(l.pathname) } : {})}>
      {({ isActive }) => (
        <span className={cx('relative flex h-[50px] w-full flex-col items-center justify-center gap-0.5 transition-colors duration-300', isActive ? 'text-ink' : 'text-sub')}>
          <span key={String(isActive)} className={cx('grid size-[22px] place-items-center', isActive && 'nav-pop')}>
            {to === '/profile' ? <Avatar size={24} ring={isActive} /> : isActive ? <Filled /> : <Icon size={21} strokeWidth={1.5} />}
          </span>
          <span className={cx('text-[10.5px] leading-none transition-[font-weight] duration-300', isActive ? 'font-semibold' : 'font-medium')}>{label}</span>
          {count > 0 && <span className="absolute right-[calc(50%-18px)] top-2 size-2 rounded-full bg-error" />}
        </span>
      )}
    </NavLink>
  )
}
