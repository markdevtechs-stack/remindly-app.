import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Camera, ChevronRight, LogOut, Pencil, Settings, Shield } from 'lucide-react'
import { useApp, useUi } from '../state/app'
import { useAuth } from '../state/auth'
import { Button, Card, PageHeader } from '../components/ui'
import { Avatar } from '../components/Avatar'
import { clearAvatar, saveAvatar, useAvatar } from '../lib/avatar'

export default function ProfilePage() {
  const { user, mode, signOut, updateName } = useAuth()
  const { toast } = useUi()
  const plan = useApp((s) => s.plan)
  const name = user?.name?.trim() || 'You'
  const photo = useAvatar(user?.id)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const cancelled = useRef(false)
  const saveName = async () => {
    if (!editing || cancelled.current) return
    setEditing(false)
    const next = draft.trim()
    if (!next || next === user?.name) return
    const err = await updateName(next)
    if (err) toast(err, 'error')
  }
  const fileRef = useRef<HTMLInputElement>(null)
  const pick = async (f: File | undefined) => {
    if (!f || !user) return
    const err = await saveAvatar(user.id, f)
    toast(err ?? 'Photo updated', err ? 'error' : 'ok')
  }

  return (
    <div className="space-y-6 lg:max-w-xl">
      <PageHeader title="Profile" />

      <div className="flex flex-col items-center pt-2 text-center">
        <button onClick={() => fileRef.current?.click()} aria-label="Change profile photo" className="tap relative">
          <Avatar size={96} />
          <span className="absolute -bottom-0.5 -right-0.5 grid size-8 place-items-center rounded-full border border-line bg-surface text-ink shadow-card">
            <Camera size={15} strokeWidth={1.8} />
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        {photo && user && (
          <button onClick={() => clearAvatar(user.id)} className="tap mt-2 text-[13px] text-sub">
            Remove photo
          </button>
        )}
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => void saveName()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                cancelled.current = true
                setEditing(false)
              }
            }}
            maxLength={40}
            enterKeyHint="done"
            aria-label="Name"
            className="mt-4 w-full max-w-[280px] border-0 bg-transparent p-0 text-center text-[22px] font-semibold tracking-tight caret-accent outline-none"
          />
        ) : (
          <button onClick={() => { cancelled.current = false; setDraft(user?.name ?? ''); setEditing(true) }} aria-label="Edit name" className="tap mt-4 inline-flex items-center gap-2">
            <h2 className="text-[22px] font-semibold tracking-tight">{name}</h2>
            <Pencil size={15} className="text-sub" />
          </button>
        )}
        {user?.email && <p className="mt-0.5 text-sm text-sub">{user.email}</p>}
        <Link to="/plan" className="tap mt-3 inline-flex items-center gap-1 rounded-full bg-muted px-3.5 py-1.5 text-[13px] font-medium">
          {plan === 'pro' ? 'Remindly Pro' : 'Free plan'} <ChevronRight size={14} className="text-sub" />
        </Link>
      </div>

      <Card className="divide-y divide-line overflow-hidden">
        <Link to="/stats" className="tap flex items-center gap-3 px-4 py-3.5 hover:bg-muted/50">
          <BarChart3 size={18} className="shrink-0 text-sub" />
          <span className="flex-1 text-[15px]">Statistics</span>
          <ChevronRight size={16} className="text-sub" />
        </Link>
        <Link to="/settings" className="tap flex items-center gap-3 px-4 py-3.5 hover:bg-muted/50">
          <Settings size={18} className="shrink-0 text-sub" />
          <span className="flex-1 text-[15px]">Settings</span>
          <ChevronRight size={16} className="text-sub" />
        </Link>
      </Card>

      <div className="space-y-2.5">
        <Button className="w-full" icon={LogOut} onClick={() => void signOut()}>
          {mode === 'device' ? 'Switch user' : 'Sign out'}
        </Button>
      </div>

      <p className="flex items-start justify-center gap-2 px-4 text-center text-xs text-sub">
        <Shield size={14} className="mt-px shrink-0" />
        <span>
          Remindly only stores what you create{mode === 'supabase' ? ', in your private account' : ', in this browser'}. Nothing is read from an app until you connect it and approve its permissions.
        </span>
      </p>
    </div>
  )
}
