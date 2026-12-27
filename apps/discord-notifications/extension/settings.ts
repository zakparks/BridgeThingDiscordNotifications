import manifest from '../public/manifest.json' with { type: 'json' }

export type Settings = {
  popups: boolean
  popupSeconds: number
  hideText: boolean
  apps: string
}

const DEFAULTS = Object.fromEntries(manifest.config.map((c) => [c.data.key, String(c.data.default)]))

/** BridgeThing stores every setting as text, and leaves out the ones never changed. */
export function readSettings(stored: Readonly<Record<string, string>>): Settings {
  const get = (key: keyof Settings) => stored[key] ?? DEFAULTS[key]
  const seconds = Number(get('popupSeconds'))
  return {
    popups: get('popups') === 'true',
    popupSeconds: Number.isFinite(seconds) ? Math.min(30, Math.max(3, seconds)) : Number(DEFAULTS.popupSeconds),
    hideText: get('hideText') === 'true',
    apps: get('apps').trim() || DEFAULTS.apps
  }
}

/** Until the Car Thing tells us its settings, assume the user wants message text hidden. */
export const UNKNOWN: Settings = { ...readSettings({}), hideText: true }
