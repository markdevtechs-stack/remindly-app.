import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && key)

export const supabase = isSupabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

export type TableName = 'events' | 'reminders' | 'notifications' | 'integrations' | 'preferences' | 'subscriptions' | 'activities' | 'track_categories' | 'attendance' | 'history'

export interface Remote {
  list(table: TableName): Promise<Record<string, unknown>[]>
  put(table: TableName, row: Record<string, unknown>): Promise<void>
  del(table: TableName, id: string): Promise<void>
}

export const supabaseRemote: Remote | null = supabase
  ? {
      async list(table) {
        const { data, error } = await supabase.from(table).select('*')
        if (error) throw error
        return data ?? []
      },
      async put(table, row) {
        const { error } = await supabase.from(table).upsert(row)
        if (error) throw error
      },
      async del(table, id) {
        const { error } = await supabase.from(table).delete().eq('id', id)
        if (error) throw error
      },
    }
  : null
