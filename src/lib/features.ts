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
export const PRO_PREVIEW_ALLOWED = import.meta.env.VITE_PRO_PREVIEW === 'true'
