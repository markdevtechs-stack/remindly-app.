import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '../types'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { uid } from '../lib/reminders'

interface AuthCtx {
  user: User | null
  loading: boolean
  mode: 'supabase' | 'device'
  signIn(email: string, password: string): Promise<string | null>
  signUp(email: string, password: string, name: string): Promise<string | null>
  startOnDevice(name: string): void
  updateName(name: string): Promise<string | null>
  signOut(): Promise<void>
  deleteAccount(): Promise<string | null>
}

const Ctx = createContext<AuthCtx | null>(null)
const LOCAL_KEY = 'remindly:deviceUser'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) {
      try {
        const raw = localStorage.getItem(LOCAL_KEY)
        if (raw) setUser(JSON.parse(raw) as User)
      } catch {
        /* ignore */
      }
      setLoading(false)
      return
    }
    const toUser = (u: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | undefined): User | null =>
      u ? { id: u.id, email: u.email ?? null, name: String(u.user_metadata?.name ?? u.email?.split('@')[0] ?? 'there') } : null
    supabase.auth.getSession().then(({ data }) => {
      setUser(toUser(data.session?.user))
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(toUser(session?.user)))
    return () => data.subscription.unsubscribe()
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.'
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }, [])

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    if (!supabase) return 'Supabase is not configured.'
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
    if (error) return error.message
    if (!data.session) return 'CHECK_EMAIL'
    return null
  }, [])

  const startOnDevice = useCallback((name: string) => {
    const existing = localStorage.getItem(LOCAL_KEY)
    const u: User = existing ? { ...(JSON.parse(existing) as User), name } : { id: uid(), email: null, name }
    localStorage.setItem(LOCAL_KEY, JSON.stringify(u))
    setUser(u)
  }, [])

  const updateName = useCallback(async (name: string) => {
    const clean = name.trim()
    if (!clean) return 'Enter a name.'
    if (supabase) {
      const { error } = await supabase.auth.updateUser({ data: { name: clean } })
      if (error) return error.message
    } else {
      const raw = localStorage.getItem(LOCAL_KEY)
      if (raw) localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...(JSON.parse(raw) as User), name: clean }))
    }
    setUser((u) => (u ? { ...u, name: clean } : u))
    return null
  }, [])

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    else setUser(null) // device mode: data stays on the device, user simply returns to the welcome screen
  }, [])

  const deleteAccount = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.rpc('delete_my_account')
      if (error) return error.message
      await supabase.auth.signOut()
    } else {
      localStorage.removeItem(LOCAL_KEY)
      setUser(null)
    }
    return null
  }, [])

  const value = useMemo<AuthCtx>(
    () => ({ user, loading, mode: isSupabaseConfigured ? 'supabase' : 'device', signIn, signUp, startOnDevice, updateName, signOut, deleteAccount }),
    [user, loading, signIn, signUp, startOnDevice, updateName, signOut, deleteAccount],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside AuthProvider')
  return c
}
