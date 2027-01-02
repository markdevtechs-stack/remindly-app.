import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, Calendar, Check, ChartNoAxesColumn, Inbox, Repeat, Search, Users, X } from 'lucide-react'
import brand from '../assets/brand.png'
import classroom from '../assets/logos/google_classroom.png'
import teams from '../assets/logos/teams.png'
import gcal from '../assets/logos/google_calendar.png'
import outlook from '../assets/logos/outlook.png'
import gmail from '../assets/logos/gmail.png'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* The Remindly intro page. Opened by tapping the "Remindly" title on the sign-in screen
   or the sidebar. Edit the words in the constants below. Always light. */

const SITE = {
  tagline: 'Your calm place for everything to remember',
  headline: 'Every deadline, class and meeting. One calm place.',
  sub: 'Remindly keeps your reminders and schedule together, tells you before things are due, and shows how your week is going.',
}

const PLACES = ['Reminders', 'Schedule', 'Deadlines', 'Repeating tasks', 'Inbox', 'Search', 'Attendance', 'Statistics', 'Notifications']

const INTRO: [string, string, string][] = [
  ['1', 'Add it in plain words.', 'Type "Dentist Friday 3pm" and it understands.'],
  ['2', 'Get told in time.', 'Choose when to be reminded, even if you missed it.'],
  ['3', 'See how you are doing.', 'Simple numbers for what you finished.'],
]

const FEATURES: { icon: ReactNode; title: string; text: string; bullets: string[]; mock: ReactNode }[] = [
  {
    icon: <Bell size={20} />,
    title: 'Reminders that fit you',
    text: 'Pick when you want to be told: a day before, an hour before, when it starts, or if you missed it.',
    bullets: ['Repeat daily, weekly or monthly', 'Snooze or move it in one tap', 'Quiet hours so nights stay calm'],
    mock: (
      <div className="space-y-2">
        {[['Dentist', 'Fri 3:00 PM'], ['Submit essay', 'Tomorrow 9:00 AM'], ['Call mom', 'Today 7:30 PM']].map(([t, w], i) => (
          <div key={t} className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-sm" style={{ opacity: 1 - i * 0.12 }}>
            <span className="grid size-5 place-items-center rounded-full border-2 border-[#d4d4d8]" />
            <span className="flex-1 text-[13px] font-medium">{t}</span>
            <span className="text-[11px] text-sub">{w}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: <Calendar size={20} />,
    title: 'One schedule',
    text: 'Your own items and, as apps connect, your classes and meetings appear in a single clean list.',
    bullets: ['Day, week and month views', 'Conflicts flagged on Pro', 'Pin what matters most'],
    mock: (
      <div className="rounded-2xl bg-white p-3.5 shadow-sm">
        <div className="mb-2 flex justify-between text-[12px] font-semibold"><span>This week</span><span className="text-sub">Jan</span></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
          {[4, 5, 6, 7, 8, 9, 10].map((d, i) => (
            <span key={d} className={cx('rounded-full py-1.5', i === 2 ? 'bg-ink text-white' : i === 4 || i === 1 ? 'bg-[#e8f0ff] text-accent' : 'text-sub')}>{d}</span>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-[#f4f6fb] px-3 py-2 text-[12px]"><b>Team sync</b> <span className="text-sub">· 10:00 AM</span></div>
      </div>
    ),
  },
  {
    icon: <Repeat size={20} />,
    title: 'Done feels good',
    text: 'Tick a task off and it gets a smooth little animation. Repeating tasks set up the next one for you.',
    bullets: ['Finished tasks stay in your history', 'Cancel instead of delete', 'Nothing is lost by accident'],
    mock: (
      <div className="space-y-2">
        {['Read chapter 4', 'Pack gym bag'].map((t, i) => (
          <div key={t} className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-sm">
            <span className={cx('grid size-5 place-items-center rounded-full', i === 0 ? 'bg-[#1f9d6b] text-white' : 'border-2 border-[#d4d4d8]')}>{i === 0 && <Check size={12} strokeWidth={3} />}</span>
            <span className={cx('text-[13px] font-medium', i === 0 && 'text-sub line-through')}>{t}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: <ChartNoAxesColumn size={20} />,
    title: 'Simple statistics',
    text: 'See what you finished, what is left and how attendance is going. Pro adds charts and history.',
    bullets: ['Tasks finished this week', 'Attendance: present and absent', 'Month and year views on Pro'],
    mock: (
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="text-[10px] font-medium uppercase tracking-widest text-sub">Tasks finished</p>
        <p className="mt-1 text-[38px] font-light leading-none tracking-tight">80<span className="text-[18px] text-sub">%</span></p>
        <div className="mt-3 h-[2px] rounded-full bg-[#e8e8ea]"><div className="h-full w-[80%] rounded-full bg-ink" /></div>
        <div className="mt-4 flex h-12 items-end gap-1.5">
          {[30, 55, 40, 75, 60, 90, 45].map((h, i) => <i key={i} className="block flex-1 origin-bottom rounded-full bg-ink/80" style={{ height: `${h}%`, animation: `bar-grow .8s ${i * 70}ms both` }} />)}
        </div>
      </div>
    ),
  },
]

const MORE: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <Users size={18} />, title: 'Your apps, together', text: 'Classroom, Teams, Outlook, Google Calendar, Gmail and Tasks are built in. Connecting them is coming soon.' },
  { icon: <Inbox size={18} />, title: 'Inbox for work', text: 'Assignments and meetings from your apps land in one inbox when they are connected.' },
  { icon: <Search size={18} />, title: 'Find anything', text: 'Search across everything you have in Remindly.' },
]

const STEPS: [string, string, string][] = [
  ['1', 'Add', 'Type a reminder or task in your own words.'],
  ['2', 'Get told', 'Remindly alerts you when you chose.'],
  ['3', 'Check in', 'See what you finished and what is next.'],
]

/** Put the real Google Play link here when the app is published. Until then the button says "Coming soon". */
const PLAY_URL = ''
const PLAY = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6"><path fill="#00d2ff" d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2z" /><path fill="#ffce00" d="M16.1 15.2l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.5 0 2.1l-3.7 2.1z" /><path fill="#ff3a44" d="M16.2 15.1L13 12 3.6 21.4c.3.4.9.4 1.6.1l11-6.4" /><path fill="#00f076" d="M16.2 8.9l-11-6.3c-.7-.4-1.3-.3-1.6.1L13 12z" /></svg>
)

const STACK = [classroom, teams, gcal, outlook, gmail]

const INFO: Record<string, [string, string]> = {
  about: ['About Remindly', 'Remindly is a calm place for the things you have to remember. Reminders, deadlines and your schedule live together, so you always know what is next.'],
  contact: ['Contact', 'Questions or ideas? Add your contact email here before launch.'],
  privacy: ['Privacy', 'Remindly only stores what you create. Replace this with your full privacy policy before launch.'],
  terms: ['Terms of use', 'Please use Remindly respectfully. Replace this with your full terms before launch.'],
}

/** A little pop of dots where you tap. */
function burst(x: number, y: number, colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899']) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (let k = 0; k < 10; k++) {
    const d = document.createElement('i')
    const size = 5 + Math.random() * 6
    Object.assign(d.style, { position: 'fixed', left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px`, borderRadius: '99px', background: colors[k % colors.length], pointerEvents: 'none', zIndex: '60' })
    document.body.appendChild(d)
    const a = (Math.PI * 2 * k) / 10 + Math.random() * 0.5
    const r = 40 + Math.random() * 40
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(0)`, opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => d.remove()
  }
}

function Reveal({ children, i = 0, className, v = 'pop' }: { children: ReactNode; i?: number; className?: string; v?: 'pop' | 'left' | 'right' | 'up' }) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'' | 'in' | 'out-up'>('')
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setState(e.isIntersecting ? 'in' : e.boundingClientRect.top < 0 ? 'out-up' : ''), { rootMargin: '-8% 0px -8% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} data-v={v} className={cx('site-rv', state, className)} style={{ ['--i' as string]: i }}>
      {children}
    </div>
  )
}

export default function AboutPage() {
  const [info, setInfo] = useState<string | null>(null)
  const [py, setPy] = useState(0)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const prev = meta?.getAttribute('content')
    meta?.setAttribute('content', '#f7f9fc')
    const on = () => setPy(Math.min(1, window.scrollY / 700))
    window.addEventListener('scroll', on, { passive: true })
    window.scrollTo(0, 0)
    return () => {
      if (prev) meta?.setAttribute('content', prev)
      window.removeEventListener('scroll', on)
    }
  }, [])

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const start = () => window.location.assign('/')
  const [soon, setSoon] = useState(false)
  const play = () => { if (PLAY_URL) window.open(PLAY_URL, '_blank', 'noopener'); else { setSoon(true); window.setTimeout(() => setSoon(false), 2200) } }

  return (
    <div className="min-h-dvh bg-[#f7f9fc] text-ink [&_*]:select-none" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('[role=dialog]')) burst(e.clientX, e.clientY) }}>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-[#f7f9fc]">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between px-5">
          <button onClick={start} aria-label="Back" className="tap pop-btn flex items-center gap-2 text-[17px] font-semibold tracking-tight">
            <img src={brand} alt="" className="size-6 object-contain" />
            Remindly
          </button>
          <button onClick={() => scrollTo('site-download')} className="tap pop-btn rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white">Get the app</button>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden px-5 pb-16 pt-14 md:pt-20">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <i className="site-cloud left-0 top-16 h-10 w-40" style={{ animationDuration: '46s' }} />
          <i className="site-cloud left-0 top-64 h-12 w-56" style={{ animationDuration: '62s', animationDelay: '-20s' }} />
          <i className="site-cloud left-0 top-[420px] h-9 w-36" style={{ animationDuration: '54s', animationDelay: '-35s' }} />
          <div className="absolute -left-24 -top-20 size-[340px] rounded-full bg-[#cfe0ff]/70 blur-3xl" />
          <div className="absolute -right-28 top-40 size-[300px] rounded-full bg-[#e6dcff]/70 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-[1040px] items-center gap-12 md:grid-cols-2">
          <div style={{ opacity: 1 - py * 0.9 }}>
            <Reveal><span className="inline-flex rounded-full border border-black/5 bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-sub shadow-sm">{SITE.tagline}</span></Reveal>
            <h1 className="site-words mt-5 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[56px]">
              {SITE.headline.split(' ').map((w, i) => (
                <span key={i}><span className="w" style={{ ['--w' as string]: i }}><span>{w}</span></span>{' '}</span>
              ))}
            </h1>
            <Reveal i={2}><p className="mt-5 max-w-[460px] text-[17px] leading-relaxed text-sub">{SITE.sub}</p></Reveal>
            <Reveal i={3}>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button onClick={start} className="tap pop-btn shine rounded-full bg-ink px-6 py-3.5 text-[15px] font-medium text-white shadow-lg">Get started</button>
                <button onClick={() => scrollTo('site-features')} className="tap pop-btn rounded-full border border-black/10 bg-white px-6 py-3.5 text-[15px] font-medium">See how it works</button>
              </div>
              <p className="mt-3 text-[12.5px] text-sub">Free to use. Pro adds more.</p>
            </Reveal>
          </div>

          {/* phone */}
          <div className="site-phone-in relative mx-auto w-[270px]" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 }) }} onPointerLeave={() => setTilt({ x: 0, y: 0 })} style={{ transform: `translateY(${py * -50}px) perspective(900px) rotateX(${py * 8 - tilt.y * 6}deg) rotateY(${tilt.x * 8}deg)`, transition: 'transform .25s ease-out' }}>
            <div aria-hidden className="absolute inset-x-6 -bottom-6 top-10 rounded-full bg-[#9db8ff]/50 blur-3xl" />
            <div className="relative overflow-hidden rounded-[42px] border-[7px] border-[#111] bg-[#fbfbfb] shadow-2xl">
              <i className="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-[#111]" />
              <div className="px-4 pb-5 pt-11">
                <p className="text-[10px] font-medium uppercase tracking-widest text-sub">Saturday, January 2</p>
                <p className="mt-1 text-[22px] font-semibold tracking-tight">Good evening.</p>
                <div className="mt-4 rounded-2xl border border-line bg-white p-3 shadow-sm">
                  <p className="mb-2 text-[10px] font-medium text-sub">This week</p>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
                    {[2, 3, 4, 5, 6, 7, 8].map((d, i) => <span key={d} className={cx('rounded-full py-1.5 font-semibold', i === 0 && 'bg-ink text-white')}>{d}</span>)}
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  {[['Essay draft', 'Due tomorrow'], ['Team sync', 'In 3 hours'], ['Dentist', 'Friday 3:00 PM']].map(([t, w]) => (
                    <div key={t} className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5">
                      <span className="size-4 rounded-full border-2 border-[#d4d4d8]" />
                      <span className="flex-1 text-[11.5px] font-medium">{t}</span>
                      <span className="text-[9.5px] text-sub">{w}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="site-chip-f absolute -left-14 top-24 flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[11.5px] shadow-xl max-md:-left-6">
              <span className="grid size-7 place-items-center rounded-full bg-[#e8f0ff] text-accent"><Bell size={14} /></span>
              <span><b className="block">Essay due soon</b><span className="text-sub">in 1 hour</span></span>
            </div>
            <div className="site-chip-f absolute -right-12 bottom-24 flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[11.5px] shadow-xl max-md:-right-5" style={{ animationDelay: '-2s' }}>
              <span className="grid size-7 place-items-center rounded-full bg-[#dff5ea] text-[#1f9d6b]"><Check size={14} strokeWidth={3} /></span>
              <span><b className="block">Read chapter 4</b><span className="text-sub">Finished</span></span>
            </div>
          </div>
        </div>
      </section>

      {/* marquee */}
      <div className="overflow-hidden border-y border-black/5 bg-white py-4" aria-label="Everything in one app">
        <div className="site-marq flex w-max gap-3">
          {[0, 1].flatMap((k) => PLACES.map((p) => <span key={p + k} className="rounded-full bg-[#f1f3f8] px-4 py-2 text-[13px] font-medium text-sub">{p}</span>))}
        </div>
      </div>

      {/* intro */}
      <section className="mx-auto max-w-[1040px] px-5 py-20 text-center">
        <Reveal><h2 className="text-[30px] font-semibold tracking-tight md:text-[40px]">Add it once. Remember it on time.</h2></Reveal>
        <Reveal i={1}><p className="mx-auto mt-3 max-w-[460px] text-[16px] text-sub">One simple app for the things you have to remember.</p></Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {INTRO.map(([n, t, s], i) => (
            <Reveal key={n} i={i}>
              <div className="lift rounded-[24px] border border-black/5 bg-white p-6 text-left shadow-sm">
                <span className="grid size-8 place-items-center rounded-full bg-ink text-[13px] font-semibold text-white">{n}</span>
                <p className="mt-4 text-[17px] font-semibold tracking-tight">{t}</p>
                <p className="mt-1.5 text-[14px] leading-snug text-sub">{s}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* features */}
      <section id="site-features" className="mx-auto max-w-[1040px] scroll-mt-16 px-5 pb-10">
        <Reveal><h2 className="text-center text-[30px] font-semibold tracking-tight md:text-[40px]">Everything you need, in one place</h2></Reveal>
        <div className="mt-12 space-y-16">
          {FEATURES.map((f, i) => (
            <article key={f.title} className={cx('grid items-center gap-8 md:grid-cols-2 md:gap-14', i % 2 === 1 && 'md:[&>*:first-child]:order-2')}>
              <Reveal v={i % 2 ? 'right' : 'left'}>
                <span className="site-ico grid size-11 place-items-center rounded-2xl bg-white shadow-sm">{f.icon}</span>
                <h3 className="mt-4 text-[24px] font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-[15.5px] leading-relaxed text-sub">{f.text}</p>
                <ul className="mt-4 space-y-2">
                  {f.bullets.map((b) => <li key={b} className="flex items-center gap-2.5 text-[14.5px]"><Check size={15} className="shrink-0 text-[#1f9d6b]" strokeWidth={2.6} />{b}</li>)}
                </ul>
              </Reveal>
              <Reveal i={1} v={i % 2 ? 'left' : 'right'}><div className="site-mock rounded-[28px] bg-gradient-to-br from-[#e6eeff] to-[#efe8ff] p-6">{f.mock}</div></Reveal>
            </article>
          ))}
        </div>

        <Reveal><h2 className="mt-24 text-center text-[26px] font-semibold tracking-tight md:text-[32px]">And more</h2></Reveal>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {MORE.map((m, i) => (
            <Reveal key={m.title} i={i}>
              <div className="lift h-full rounded-[24px] border border-black/5 bg-white p-5 shadow-sm">
                <span className="grid size-9 place-items-center rounded-xl bg-[#f1f3f8]">{m.icon}</span>
                <p className="mt-3 text-[16px] font-semibold tracking-tight">{m.title}</p>
                <p className="mt-1 text-[14px] leading-snug text-sub">{m.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal i={1}>
          <div className="mt-6 flex items-center justify-center -space-x-2">
            {STACK.map((src) => <span key={src} className="lift grid size-11 place-items-center rounded-full border-2 border-[#f7f9fc] bg-white shadow-sm"><img src={src} alt="" className="size-5 object-contain" /></span>)}
          </div>
        </Reveal>
      </section>

      {/* how */}
      <section className="mx-auto max-w-[1040px] px-5 py-20">
        <Reveal><h2 className="text-center text-[30px] font-semibold tracking-tight md:text-[40px]">How it works</h2></Reveal>
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map(([n, t, s], i) => (
            <Reveal key={n} i={i} className="text-center">
              <span className="lift mx-auto grid size-12 place-items-center rounded-full bg-white text-[18px] font-semibold shadow-md">{n}</span>
              <p className="mt-4 text-[18px] font-semibold tracking-tight">{t}</p>
              <p className="mx-auto mt-1 max-w-[240px] text-[14.5px] text-sub">{s}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* cta */}
      <section id="site-download" className="scroll-mt-16 px-5 pb-16">
        <Reveal>
          <div className="cta-card relative mx-auto max-w-[1040px] overflow-hidden rounded-[36px] bg-[#0b0b0f] px-6 py-16 text-center text-white md:py-20">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <i className="cta-orb left-[-60px] top-[-80px] size-[260px] bg-[#3b82f6]/45" />
              <i className="cta-orb right-[-70px] bottom-[-90px] size-[280px] bg-[#8b5cf6]/40" style={{ animationDelay: '-4s' }} />
              <i className="cta-orb left-[40%] top-[55%] size-[160px] bg-[#10b981]/25" style={{ animationDelay: '-7s' }} />
              <span className="site-chip-f absolute left-5 top-10 hidden items-center gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[12px] backdrop-blur-sm md:flex"><Bell size={14} />Essay due in 1 hour</span>
              <span className="site-chip-f absolute bottom-10 right-8 hidden items-center gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[12px] backdrop-blur-sm md:flex" style={{ animationDelay: '-2.5s' }}><Check size={14} />Read chapter 4 finished</span>
            </div>
            <div className="relative">
              <span className="cta-icon mx-auto grid size-16 place-items-center rounded-[22px] bg-white shadow-[0_12px_40px_rgba(59,130,246,.5)]"><img src={brand} alt="" className="size-9 object-contain" /></span>
              <h2 className="mx-auto mt-7 max-w-[560px] text-balance text-[30px] font-semibold leading-[1.1] tracking-[-0.02em] md:text-[42px]">Everything to remember. One calm place.</h2>
              <p className="mx-auto mt-4 max-w-[380px] text-[15.5px] leading-relaxed text-white/60">Free to start. No card needed.</p>
              <button onClick={play} className="tap pop-btn shine mt-9 inline-flex items-center gap-3.5 rounded-2xl bg-white py-3.5 pl-5 pr-7 text-left text-ink shadow-[0_10px_34px_rgba(255,255,255,.18)]">
                {PLAY}
                <span className="leading-tight"><small className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-sub">Get it on</small><b className="text-[19px] font-semibold tracking-tight">Google Play</b></span>
              </button>
              <div className="mt-5 h-8">
                <span className={cx('inline-block rounded-full bg-white/10 px-3.5 py-1.5 text-[12.5px] text-white/80 transition-all duration-300', soon ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0')}>Coming soon to Google Play</span>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* footer */}
      <footer className="border-t border-black/5 bg-white px-5 py-10">
        <div className="mx-auto grid max-w-[1040px] gap-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <span className="flex items-center gap-2 text-[16px] font-semibold tracking-tight"><img src={brand} alt="" className="size-6 object-contain" />Remindly</span>
            <p className="mt-2 max-w-[260px] text-[13.5px] text-sub">{SITE.tagline}.</p>
          </div>
          {[
            ['Product', [['Features', () => scrollTo('site-features')], ['Get the app', () => scrollTo('site-download')]]],
            ['Company', [['About', () => setInfo('about')], ['Contact', () => setInfo('contact')]]],
            ['Legal', [['Privacy', () => setInfo('privacy')], ['Terms', () => setInfo('terms')]]],
          ].map(([h, links]) => (
            <nav key={h as string} aria-label={h as string} className="flex flex-col items-start gap-2">
              <h4 className="text-[12px] font-medium uppercase tracking-widest text-sub">{h as string}</h4>
              {(links as [string, () => void][]).map(([l, fn]) => <button key={l} onClick={fn} className="tap text-[14px]">{l}</button>)}
            </nav>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-[1040px] text-[12.5px] text-sub">© {new Date().getFullYear()} Remindly. All rights reserved.</p>
      </footer>

      {info && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={INFO[info][0]}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setInfo(null)} />
          <div className="relative w-full max-w-[460px] rounded-t-[28px] bg-white p-6 pb-10 shadow-2xl sm:rounded-[28px]">
            <button aria-label="Close" onClick={() => setInfo(null)} className="tap absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-[#f1f3f8]"><X size={16} /></button>
            <h3 className="text-[20px] font-semibold tracking-tight">{INFO[info][0]}</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-sub">{INFO[info][1]}</p>
          </div>
        </div>
      )}
    </div>
  )
}
