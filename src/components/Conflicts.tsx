import { useState } from 'react'
import { AlertTriangle, ExternalLink } from 'lucide-react'
import type { Conflict } from '../lib/conflicts'
import type { UnifiedEvent } from '../lib/dedupe'
import { useActions, useTz, useUi } from '../state/app'
import { fmtDayKey, fmtTime, dayKey } from '../lib/time'
import { PROVIDERS } from '../lib/providers'
import { Button, Confirm, cx } from './ui'

const range = (e: UnifiedEvent, tz: string) => (e.ends_at ? `${fmtTime(e.starts_at, tz)} – ${fmtTime(e.ends_at, tz)}` : fmtTime(e.starts_at, tz))

/** Overlapping items, the free times that would fit, and a confirmation before anything moves. */
export function ConflictList({ conflicts }: { conflicts: Conflict[] }) {
  const tz = useTz()
  const actions = useActions()
  const { toast, openActions } = useUi()
  const [move, setMove] = useState<{ ev: UnifiedEvent; to: string } | null>(null)

  return (
    <div className="space-y-2.5">
      {conflicts.map((c) => (
        <div key={`${c.a.id}-${c.b.id}`} className="rounded-card border border-line bg-surface p-4 shadow-card">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-warning">
            <AlertTriangle size={14} />
            Overlap · {c.overlapMin} min · {fmtDayKey(dayKey(c.b.starts_at, tz), { weekday: 'short', month: 'short', day: 'numeric' })}
          </p>
          {[c.a, c.b].map((e) => (
            <div key={e.id} className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
              <span className="truncate font-medium">{e.title}</span>
              <span className="shrink-0 text-xs text-sub">
                {range(e, tz)} · {PROVIDERS[e.provider].name.replace('Microsoft ', '')}
              </span>
            </div>
          ))}

          {c.movable ? (
            <div className="mt-3 border-t border-line pt-3">
              {c.suggestions.length > 0 ? (
                <>
                  <p className="mb-1.5 text-xs text-sub">Move “{c.movable.title}” to</p>
                  <div className="flex flex-wrap gap-1.5">
                    {c.suggestions.map((s) => (
                      <button key={s} onClick={() => setMove({ ev: c.movable!, to: s })} className={cx('tap rounded-full border border-line bg-surface px-3 py-1 text-[13px] hover:bg-muted')}>
                        {fmtTime(s, tz)}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-sub">No free slot of that length today.</p>
                  <Button size="sm" onClick={() => openActions(c.movable!.id)}>
                    Pick a time
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-xs text-sub">Both come from other apps. Change one there; Remindly won't edit them.</p>
              {[c.a, c.b].find((e) => e.source_url) && (
                <a href={[c.a, c.b].find((e) => e.source_url)!.source_url!} target="_blank" rel="noreferrer">
                  <Button size="sm" icon={ExternalLink}>
                    Open
                  </Button>
                </a>
              )}
            </div>
          )}
        </div>
      ))}

      <Confirm
        open={!!move}
        title="Move this?"
        body={move ? `Move “${move.ev.title}” to ${fmtDayKey(dayKey(move.to, tz), { weekday: 'short', month: 'short', day: 'numeric' })}, ${fmtTime(move.to, tz)}? Its reminders move with it.` : ''}
        confirmLabel="Move"
        onCancel={() => setMove(null)}
        onConfirm={() => {
          if (move) {
            actions.reschedule(move.ev.id, move.to)
            toast('Moved')
          }
          setMove(null)
        }}
      />
    </div>
  )
}
