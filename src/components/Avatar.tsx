import { useAuth } from '../state/auth'
import { useAvatar } from '../lib/avatar'
import { cx } from './ui'

/** Round profile picture: the saved photo, or the first letter of the name. */
export function Avatar({ size = 40, className, ring }: { size?: number; className?: string; ring?: boolean }) {
  const { user } = useAuth()
  const photo = useAvatar(user?.id)
  const letter = (user?.name ?? '?').trim().slice(0, 1).toUpperCase() || '?'
  return photo ? (
    <img src={photo} alt="" style={{ width: size, height: size }} className={cx('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-ink', className)} />
  ) : (
    <span aria-hidden style={{ width: size, height: size, fontSize: size * 0.42 }} className={cx('grid shrink-0 place-items-center rounded-full bg-ink font-semibold text-bg', ring && 'ring-2 ring-ink ring-offset-2 ring-offset-bg', className)}>
      {letter}
    </span>
  )
}
