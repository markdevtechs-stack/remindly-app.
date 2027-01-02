import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { EventRow, User } from '../types'
import { createStore, useStoreState } from './store'
import type { AppState, Store } from './store'
import { supabaseRemote } from '../lib/supabase'
import { dedupeEvents } from '../lib/dedupe'
import { findConflicts } from '../lib/conflicts'
import type { Conflict } from '../lib/conflicts'
import type { UnifiedEvent } from '../lib/dedupe'

const StoreCtx = createContext<Store | null>(null)

export function StoreProvider({ user, children }: { user: User; children: ReactNode }) {
  const store = useMemo(() => createStore(user, supabaseRemote), [user])

  useEffect(() => {
    void store.actions.refresh()
    store.actions.ensureCategories()
    store.actions.tick()
    const id = window.setInterval(() => {
      store.actions.tick()
      void store.actions.flush()
    }, 15000)
    const poll = window.setInterval(() => void store.actions.refresh(), 5 * 60000)
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        store.actions.tick()
        void store.actions.refresh()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVis)
      store.destroy()
    }
  }, [store])

  // timezone follows the device automatically
  useEffect(() => {
    const sync = () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (tz && store.getState().prefs.timezone !== tz) store.actions.savePrefs({ timezone: tz })
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [store])

  // alerts are always on: ask for browser permission once, on the first tap (browsers require a gesture)
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return
    const ask = () => void Notification.requestPermission().catch(() => undefined)
    window.addEventListener('pointerup', ask, { once: true })
    return () => window.removeEventListener('pointerup', ask)
  }, [])

  // theme
  // system notifications while the app is open in a background tab (permission is requested on first tap)
  useEffect(
    () =>
      store.actions.onDeliver((ns) => {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState !== 'hidden') return
        for (const n of ns) {
          try {
            new Notification(n.title, { body: n.body, tag: n.id })
          } catch {
            /* some mobile browsers only allow notifications from a service worker */
          }
        }
      }),
    [store],
  )

  const theme = useStoreState(store, (s) => s.prefs.theme)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0F1114' : '#F7F8FA')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  return <StoreCtx.Provider value={store}>{children}</StoreCtx.Provider>
}

export function useStore(): Store {
  const s = useContext(StoreCtx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}
export const useApp = <T,>(selector: (s: AppState) => T): T => useStoreState(useStore(), selector)
export const useActions = () => useStore().actions
export const useTz = () => useApp((s) => s.prefs.timezone)
export const usePro = () => useApp((s) => s.plan === 'pro')

/** Re-renders on an interval so relative labels ("in 5 min") stay honest. */
export function useNow(ms = 30000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

/** All visible events, duplicates collapsed, in chronological order. */
export function useUnified(): UnifiedEvent[] {
  const events = useApp((s) => s.events)
  return useMemo(() => dedupeEvents(events.filter((e) => !e.deleted_at && !e.cancelled_at)), [events])
}

/** Overlapping meetings and appointments. Only computed on Pro. */
export function useConflicts(now: Date): Conflict[] {
  const events = useUnified()
  const tz = useTz()
  const pro = usePro()
  const minute = Math.floor(now.getTime() / 60000)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (pro ? findConflicts(events, new Date(minute * 60000), tz) : []), [events, tz, pro, minute])
}

/* ---------------- UI context: toasts, create sheet, confirm ---------------- */

export interface CreateOpts {
  edit?: EventRow
  prefill?: Partial<EventRow> & { quick?: string }
}
export type Panel = { type: 'actions'; id: string } | { type: 'search' } | { type: 'assistant' } | null
interface UiCtx {
  panel: Panel
  openActions(id: string): void
  openSearch(): void
  openAssistant(): void
  closePanel(): void
  toast(msg: string, kind?: 'ok' | 'error'): void
  openCreate(opts?: CreateOpts): void
  closeCreate(): void
  create: { open: boolean; opts: CreateOpts }
  toasts: { id: number; msg: string; kind: 'ok' | 'error'; out?: boolean }[]
}
const Ui = createContext<UiCtx | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<UiCtx['toasts']>([])
  const [create, setCreate] = useState<UiCtx['create']>({ open: false, opts: {} })
  const [panel, setPanel] = useState<Panel>(null)
  const n = useRef(0)
  const toast = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = ++n.current
    setToasts((t) => [...t, { id, msg, kind }])
    window.setTimeout(() => setToasts((t) => t.map((x) => (x.id === id ? { ...x, out: true } : x))), 3200)
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3480)
  }, [])
  const openCreate = useCallback((opts: CreateOpts = {}) => setCreate({ open: true, opts }), [])
  const closeCreate = useCallback(() => setCreate((c) => ({ ...c, open: false })), [])
  const openActions = useCallback((id: string) => setPanel({ type: 'actions', id }), [])
  const openSearch = useCallback(() => setPanel({ type: 'search' }), [])
  const openAssistant = useCallback(() => setPanel({ type: 'assistant' }), [])
  const closePanel = useCallback(() => setPanel(null), [])
  const value = useMemo(
    () => ({ toast, openCreate, closeCreate, create, toasts, panel, openActions, openSearch, openAssistant, closePanel }),
    [toast, openCreate, closeCreate, create, toasts, panel, openActions, openSearch, openAssistant, closePanel],
  )
  return <Ui.Provider value={value}>{children}</Ui.Provider>
}
export function useUi(): UiCtx {
  const c = useContext(Ui)
  if (!c) throw new Error('useUi outside UiProvider')
  return c
}

/* Reminders grouped by event, cached per array identity so rows can share one pass. */
import type { ReminderRow } from '../types'
const remMapCache = new WeakMap<ReminderRow[], Map<string, ReminderRow[]>>()
export function useReminderMap(): Map<string, ReminderRow[]> {
  const reminders = useApp((s) => s.reminders)
  let m = remMapCache.get(reminders)
  if (!m) {
    m = new Map()
    for (const r of reminders) {
      const l = m.get(r.event_id)
      if (l) l.push(r)
      else m.set(r.event_id, [r])
    }
    remMapCache.set(reminders, m)
  }
  return m
}
