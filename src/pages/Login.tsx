import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CalendarCheck, Eye, EyeOff, HardDrive, Lock, Mail, ShieldCheck, User } from 'lucide-react'
import { useAuth } from '../state/auth'
import { logoFor } from '../lib/providers'
import type { ProviderId } from '../types'
import { Spinner } from '../components/ui'
import brand from '../assets/brand.png'

const SHOWCASE: { id: ProviderId; label: string; line: string }[] = [
  { id: 'google_classroom', label: 'Assignment due', line: 'Essay draft · tomorrow' },
  { id: 'teams', label: 'Next meeting', line: 'Team sync · in 3 hours' },
  { id: 'google_calendar', label: 'Today', line: '3 things on your schedule' },
]

const field =
  'flex h-12 items-center gap-3 rounded-full border border-white/70 bg-white/70 px-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] backdrop-blur transition focus-within:border-ink/25 focus-within:bg-white'
const bare = 'min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-sub'

export default function LoginPage() {
  const { mode, signIn, signUp, startOnDevice } = useAuth()
  const [tab, setTab] = useState<'in' | 'up'>('in')
  // the preview cards shrink to whatever room is left between the title and the form, and step aside if there is almost none
  const slot = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = slot.current
    if (!el) return
    const measure = () => setScale(Math.min(1, (el.clientHeight - 8) / 176))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    setBusy(true)
    const err = tab === 'in' ? await signIn(email.trim(), password) : await signUp(email.trim(), password, name.trim() || email.split('@')[0])
    setBusy(false)
    if (err === 'CHECK_EMAIL') setMsg({ text: 'Check your email to confirm your account, then sign in.', ok: true })
    else if (err) setMsg({ text: err, ok: false })
  }

  // The sign-in screen is always light and never scrolls, whatever the app theme is.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const prev = meta?.getAttribute('content') ?? null
    meta?.setAttribute('content', '#f7f9fc')
    document.documentElement.classList.add('login-lock')
    return () => {
      document.documentElement.classList.remove('login-lock')
      if (prev) meta?.setAttribute('content', prev)
    }
  }, [])

  return (
    <div className="login-light fixed inset-0 overflow-hidden bg-[#f7f9fc]">
      {/* soft ambient light */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-80px] size-[340px] rounded-full bg-[#cfe0ff]/70 blur-3xl" />
        <div className="absolute -right-28 top-40 size-[300px] rounded-full bg-[#e6dcff]/70 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-[340px] rounded-full bg-[#d6f3e6]/70 blur-3xl" />
      </div>

      <div className="relative mx-auto flex h-full w-full max-w-[420px] flex-col min-[1100px]:justify-center min-[1100px]:gap-10 px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),28px)]">
        {/* brand */}
        <div className="anim-fade pt-6 text-center max-[780px]:pt-2">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-white shadow-[0_8px_24px_rgba(37,99,235,0.22)]">
            <img src={brand} alt="" className="size-9 object-contain" />
          </span>
          <h1 className="mt-4 max-[780px]:mt-2.5"><a href="/about" aria-label="About Remindly" className="tap text-[28px] font-semibold tracking-tight">Remindly</a></h1>
          <p className="mx-auto mt-1.5 max-w-[300px] text-[15px] leading-snug text-sub max-[720px]:hidden">Everything you need to remember, from every app, in one calm place.</p>
        </div>

        {/* wide screens: the preview cards float on both sides of the form instead of above it */}
        <div aria-hidden className="pointer-events-none fixed inset-0 hidden min-[1100px]:block">
          {SHOWCASE.map((c, i) => {
            const logo = logoFor(c.id)
            const pos = [
              'left-[calc(50%-500px)] top-[calc(50%-50px)] -rotate-3',
              'left-[calc(50%+230px)] top-[calc(50%+20px)] rotate-2',
              'left-[calc(50%-470px)] top-[calc(50%+110px)] rotate-1',
            ][i]
            return (
              <div key={c.id} className={`login-float absolute ${pos} flex w-[260px] items-center gap-3 rounded-[22px] border border-white/80 bg-white/70 p-3.5 shadow-[0_14px_40px_rgba(40,60,120,0.12)] backdrop-blur-xl`} style={{ animationDelay: `${-i * 1.7}s` }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
                  {logo ? <img src={logo} alt="" className="size-6 object-contain" /> : <CalendarCheck size={18} />}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-sub">{c.label}</span>
                  <span className="block truncate text-[13.5px] font-medium">{c.line}</span>
                </span>
              </div>
            )
          })}
        </div>

        {/* floating preview cards (phones and narrow windows) */}
        <div ref={slot} className="flex min-h-0 flex-1 min-[1100px]:hidden items-center justify-center overflow-hidden py-1">
        <div aria-hidden className="relative mx-auto shrink-0" style={{ width: 340 * Math.max(scale, 0.4), height: 176 * Math.max(scale, 0.4), display: scale < 0.4 ? 'none' : undefined }}>
        <div className="absolute left-0 top-0 h-[176px] w-[340px] origin-top-left" style={{ transform: `scale(${Math.max(scale, 0.4)})` }}>
          {SHOWCASE.map((c, i) => {
            const logo = logoFor(c.id)
            const pos = ['left-0 top-0 -rotate-2', 'right-0 top-[58px] rotate-1', 'left-4 top-[116px] -rotate-1'][i]
            return (
              <div key={c.id} className={`absolute ${pos} flex w-[235px] items-center gap-3 rounded-[22px] border border-white/80 bg-white/70 p-3 shadow-[0_10px_30px_rgba(40,60,120,0.10)] backdrop-blur-xl`} style={{ zIndex: i + 1 }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
                  {logo ? <img src={logo} alt="" className="size-6 object-contain" /> : <CalendarCheck size={18} />}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-sub">{c.label}</span>
                  <span className="block truncate text-[13px] font-medium">{c.line}</span>
                </span>
              </div>
            )
          })}
        </div>
        </div>
        </div>

        {/* form card */}
        <div className="anim-sheet rounded-[32px] border border-white/80 bg-white/60 p-5 shadow-[0_20px_60px_rgba(40,60,120,0.12)] backdrop-blur-2xl">
          {mode === 'device' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                startOnDevice(name.trim() || 'there')
              }}
              className="space-y-3.5"
            >
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Welcome</h2>
                <p className="mt-0.5 text-[13px] text-sub">What should we call you?</p>
              </div>
              <label className={field}>
                <User size={18} className="shrink-0 text-sub" />
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" className={bare} />
              </label>
              <button type="submit" className="tap flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-medium text-bg shadow-[0_8px_20px_rgba(0,0,0,0.18)] active:scale-[0.99]">
                Get started <ArrowRight size={17} />
              </button>
              <p className="flex items-start max-[720px]:hidden gap-2 pt-1 text-xs leading-relaxed text-sub">
                <HardDrive size={14} className="mt-0.5 shrink-0" />
                Supabase isn't set up yet, so your data stays only in this browser. Add your Supabase keys to turn on accounts and sync across devices.
              </p>
            </form>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 rounded-full border border-white/70 bg-white/50 p-1">
                {(['in', 'up'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTab(t)
                      setMsg(null)
                    }}
                    className={`tap h-10 rounded-full text-[14px] font-medium transition ${tab === t ? 'bg-white text-ink shadow-[0_2px_8px_rgba(0,0,0,0.08)]' : 'text-sub'}`}
                  >
                    {t === 'in' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>
              <form onSubmit={submit} className="space-y-3">
                {tab === 'up' ? (
                  <label className={field}>
                    <User size={18} className="shrink-0 text-sub" />
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" autoComplete="name" className={bare} />
                  </label>
                ) : (
                  <div aria-hidden className="h-12" />
                )}
                <label className={field}>
                  <Mail size={18} className="shrink-0 text-sub" />
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" className={bare} />
                </label>
                <label className={field}>
                  <Lock size={18} className="shrink-0 text-sub" />
                  <input type={show ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete={tab === 'in' ? 'current-password' : 'new-password'} className={bare} />
                  <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)} className="tap -mr-2 grid size-9 shrink-0 place-items-center rounded-full text-sub">
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </label>
                {msg && <p className={`rounded-2xl px-3.5 py-2.5 text-[13px] ${msg.ok ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{msg.text}</p>}
                <button type="submit" disabled={busy} className="tap flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-medium text-bg shadow-[0_8px_20px_rgba(0,0,0,0.18)] active:scale-[0.99] disabled:opacity-60">
                  {busy ? <Spinner /> : tab === 'in' ? 'Sign in' : 'Create account'}
                </button>
              </form>
            </>
          )}
        </div>

        <div className="mt-auto min-[1100px]:mt-0 pt-6 text-center max-[780px]:pt-3">
          <p className="flex items-center justify-center gap-1.5 text-xs text-sub">
            <ShieldCheck size={14} /> Your data is private to you. Calendars and mail are only read after you connect them.
          </p>
        </div>
      </div>
    </div>
  )
}
