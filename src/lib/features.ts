/**
 * Feature switches. The assistant is built but switched off for now.
 * Set ASSISTANT_ENABLED to true to bring back the Home button, the sidebar
 * entry, the assistant panel, and its line in the Pro feature list.
 */
export const ASSISTANT_ENABLED = false

/**
 * Developer switch for trying Pro without billing. Always on in "this device" mode.
 * With a real account it only appears when VITE_PRO_PREVIEW=true is set at build time,
 * so real users never see it. It changes this device only and grants nothing on the server.
 */
const DEV_KEY = 'remindly:devtools'
/** True when the build allows it, or this device was switched to developer mode (open /plan?dev=1, or tap the plan title 5 times). */
export function proPreviewAllowed(): boolean {
  if (import.meta.env.VITE_PRO_PREVIEW === 'true') return true
  try {
    return localStorage.getItem(DEV_KEY) === '1'
  } catch {
    return false
  }
}
export function setDevTools(on: boolean) {
  try {
    if (on) localStorage.setItem(DEV_KEY, '1')
    else localStorage.removeItem(DEV_KEY)
  } catch {
    /* storage unavailable */
  }
}
