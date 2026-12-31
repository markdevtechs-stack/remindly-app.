import { useSyncExternalStore } from 'react'

// The profile photo is kept on this device only (the preferences table has no photo column yet).
const key = (uid: string) => `remindly:${uid}:avatar`
const EVT = 'remindly-avatar'

export function getAvatar(uid: string | undefined): string | null {
  if (!uid) return null
  try {
    return localStorage.getItem(key(uid))
  } catch {
    return null
  }
}

export function useAvatar(uid: string | undefined): string | null {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVT, cb)
      return () => window.removeEventListener(EVT, cb)
    },
    () => getAvatar(uid),
    () => null,
  )
}

export function clearAvatar(uid: string) {
  try {
    localStorage.removeItem(key(uid))
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVT))
}

/** Center-crops the picked image to a small square JPEG and stores it. Returns an error message or null. */
export async function saveAvatar(uid: string, file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return 'Please choose an image.'
  try {
    const bmp = await createImageBitmap(file)
    const size = 256
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')
    if (!ctx) return "This browser can't process the photo."
    const s = Math.min(bmp.width, bmp.height)
    ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
    localStorage.setItem(key(uid), c.toDataURL('image/jpeg', 0.85))
    window.dispatchEvent(new Event(EVT))
    return null
  } catch {
    return "Couldn't read that photo. Try another one."
  }
}
