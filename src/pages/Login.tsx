import { useState } from 'react'
import { Bell, HardDrive } from 'lucide-react'
import { useAuth } from '../state/auth'
import { Button, Card, Field, inputCls } from '../components/ui'

export default function LoginPage() {
  const { mode, signIn, signUp, startOnDevice } = useAuth()
  const [tab, setTab] = useState<'in' | 'up'>('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-ink text-bg">
            <Bell size={22} />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">Remindly</h1>
          <p className="mt-1.5 text-[15px] text-sub">Stop checking multiple apps just to remember what you need to do.</p>
        </div>

        {mode === 'device' ? (
          <Card className="p-5">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                startOnDevice(name.trim() || 'there')
              }}
              className="space-y-4"
            >
              <Field label="What should we call you?">
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={inputCls} />
              </Field>
              <Button type="submit" variant="primary" className="w-full">
                Get started
              </Button>
              <p className="flex items-start gap-2 text-xs text-sub">
                <HardDrive size={14} className="mt-0.5 shrink-0" />
                Supabase isn't configured, so your data is stored only in this browser. Add your Supabase keys to enable accounts and multi-device sync (see README).
              </p>
            </form>
          </Card>
        ) : (
          <Card className="p-5">
            <div className="mb-4 flex rounded-full bg-muted p-1">
              {(['in', 'up'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={`tap flex-1 rounded-full py-1.5 text-[13px] font-medium ${tab === t ? 'bg-surface ' : 'text-sub'}`}>
                  {t === 'in' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="space-y-4">
              {tab === 'up' && (
                <Field label="Name">
                  <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="name" />
                </Field>
              )}
              <Field label="Email">
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" />
              </Field>
              <Field label="Password">
                <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoComplete={tab === 'in' ? 'current-password' : 'new-password'} />
              </Field>
              {msg && <p className={`rounded-ctl px-3 py-2 text-[13px] ${msg.ok ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{msg.text}</p>}
              <Button type="submit" variant="primary" className="w-full" loading={busy}>
                {tab === 'in' ? 'Sign in' : 'Create account'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  )
}
