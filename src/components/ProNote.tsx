import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'

/** Shown where a Pro feature would be. Says plainly what it is and where to turn it on. */
export function ProNote({ feature, onNavigate }: { feature: string; onNavigate?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-muted px-4 py-3.5 text-sm">
      <Sparkles size={16} className="mt-0.5 shrink-0 text-accent" />
      <p className="text-sub">
        <span className="font-medium text-ink">{feature}</span> is part of Remindly Pro.{' '}
        <Link to="/settings#pro" onClick={onNavigate} className="font-medium text-accent">
          See Pro
        </Link>
      </p>
    </div>
  )
}
