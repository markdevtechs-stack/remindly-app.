import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
export { cx }

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  icon?: LucideIcon
  loading?: boolean
}
export function Button({ variant = 'secondary', size = 'md', icon: Icon, loading, className, children, disabled, ...p }: BtnProps) {
  const base = 'tap inline-flex items-center justify-center gap-2 rounded-full font-medium select-none disabled:opacity-50'
  const sizes = size === 'sm' ? 'h-9 px-3.5 text-[13px]' : 'h-10 px-5 text-sm'
  const variants = {
    primary: 'bg-ink text-bg hover:opacity-85',
    secondary: 'border border-line bg-surface text-ink hover:bg-muted',
    ghost: 'text-sub hover:bg-muted hover:text-ink',
    danger: 'border border-line bg-surface text-error hover:bg-error/10',
  }[variant]
  return (
    <button className={cx(base, sizes, variants, className)} disabled={disabled || loading} {...p}>
      {loading ? <Spinner /> : Icon ? <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2} /> : null}
      {children}
    </button>
  )
}

export function Spinner() {
  return <span className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-label="Loading" />
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('rounded-card border border-line bg-surface shadow-card', className)} {...p}>
      {children}
    </div>
  )
}

export function IconTile({ icon: Icon, tint, tile, size = 40, logo }: { icon: LucideIcon; tint: string; tile: string; size?: number; logo?: string }) {
  if (logo) {
    return (
      <span className="grid shrink-0 place-items-center border border-line bg-white shadow-sm" style={{ width: size, height: size, borderRadius: size * 0.3 }}>
        <img src={logo} alt="" draggable={false} style={{ width: size * 0.7, height: size * 0.7 }} className="object-contain" />
      </span>
    )
  }
  return (
    <span
      className="grid shrink-0 place-items-center text-white shadow-sm"
      style={{ width: size, height: size, borderRadius: size * 0.3, background: `linear-gradient(150deg, ${tint}, color-mix(in srgb, ${tint} 75%, #000))` }}
      data-tile={tile}
    >
      <Icon size={size * 0.52} strokeWidth={2} />
    </span>
  )
}

const TONES = {
  accent: 'bg-accent-soft text-accent',
  neutral: 'bg-muted text-sub',
  error: 'bg-error/10 text-error',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-[#b57a1c] dark:text-warning',
}
export function Badge({ tone = 'neutral', children, dot }: { tone?: keyof typeof TONES; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4', TONES[tone])}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />
}

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-muted text-sub">
        <Icon size={20} strokeWidth={1.8} />
      </span>
      <p className="text-[15px] font-medium">{title}</p>
      {body && <p className="mt-1 max-w-xs text-sm text-sub">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  return (
    <div role="tablist" className={cx('flex rounded-full border border-line bg-surface p-1 shadow-card', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'tap flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[13px] font-medium',
            value === o.value ? 'bg-muted text-ink' : 'text-ink/60 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('tap relative h-6 w-10 shrink-0 rounded-full', checked ? 'bg-success' : 'bg-line')}
    >
      <span className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all duration-200', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
  )
}

export const inputCls =
  'tap h-11 w-full rounded-full border border-line bg-surface px-4 text-sm placeholder:text-sub focus:border-ink/30 focus:outline-none focus:ring-4 focus:ring-ink/5'

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-sub">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs">{hint}</span>}
    </label>
  )
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  // On phones the on-screen keyboard covers the bottom of the page without resizing it.
  // Fit the sheet to the visible area so the keyboard never sits on top of the content.
  const [vv, setVv] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const v = window.visualViewport
    if (!open || !v) return
    const sync = () => setVv({ top: v.offsetTop, height: v.height })
    sync()
    v.addEventListener('resize', sync)
    v.addEventListener('scroll', sync)
    return () => {
      v.removeEventListener('resize', sync)
      v.removeEventListener('scroll', sync)
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-x-0 z-50 flex items-end justify-center sm:items-center" style={vv ? { top: vv.top, height: vv.height } : { top: 0, bottom: 0 }} role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 backdrop-blur-[2px]" style={{ background: 'var(--overlay)' }} onClick={onClose} />
      <div className="anim-sheet relative flex max-h-[92%] w-full flex-col rounded-t-[32px] bg-surface shadow-2xl sm:max-w-lg sm:rounded-[32px]">
        <div className="relative flex items-center px-4 pb-3 pt-4">
          <button aria-label="Close" onClick={onClose} className="tap grid size-10 place-items-center rounded-full border border-line bg-surface text-ink hover:bg-muted">
            <X size={18} />
          </button>
          <h2 className="pointer-events-none absolute inset-x-0 text-center text-base font-semibold">{title}</h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="safe-bottom px-5 pb-4 pt-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Confirm({ open, title, body, confirmLabel, onConfirm, onCancel }: { open: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" className="flex-1 !bg-error" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="pb-2 text-sm text-sub">{body}</p>
    </Sheet>
  )
}

export function CircleBtn({ className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={cx('tap relative grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink shadow-card hover:bg-muted', className)} {...p}>
      {children}
    </button>
  )
}

/** ChatGPT-style header: circular buttons at the edges, centred title on mobile. */
export function PageHeader({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <header className="relative mb-5 flex min-h-11 items-center justify-between gap-3 md:mb-7">
      <div className="z-10 min-w-11">{left}</div>
      <h1 className="pointer-events-none absolute inset-x-0 text-center text-[17px] font-semibold tracking-tight md:pointer-events-auto md:static md:order-first md:flex-1 md:text-left md:text-[28px]">{title}</h1>
      <div className="z-10 flex min-w-11 justify-end gap-2">{right}</div>
    </header>
  )
}

/** Smoothly expanding block (grid-rows trick). Hidden content is inert so it can't be tabbed into. */
export function Expand({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={cx('grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
      <div className="min-h-0 overflow-hidden" aria-hidden={!open} {...(open ? {} : ({ inert: '' } as object))}>
        {children}
      </div>
    </div>
  )
}

/** A quiet card that shows one line when closed and expands on tap. */
export function Disclosure({ title, summary, icon: Icon, open, onToggle, children }: { title: string; summary?: ReactNode; icon?: LucideIcon; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface shadow-card">
      <button onClick={onToggle} aria-expanded={open} className="tap flex w-full items-center gap-3 px-4 py-3.5 text-left">
        {Icon && <Icon size={20} strokeWidth={1.7} className="shrink-0 text-sub" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">{title}</span>
          {summary && <span className="block truncate text-[13px] text-sub">{summary}</span>}
        </span>
        <ChevronDown size={18} className={cx('shrink-0 text-sub transition-transform duration-300', open && 'rotate-180')} />
      </button>
      <Expand open={open}>
        <div className="px-4 pb-4">{children}</div>
      </Expand>
    </div>
  )
}
