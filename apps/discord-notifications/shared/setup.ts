import { PORT } from './types.ts'

/**
 * How the settings page, inside BridgeThing on the PC, talks to the extension. BridgeThing makes these
 * requests on the PC itself, so the client secret is never sent to the Car Thing.
 */
export const SETUP_URL = `http://127.0.0.1:${PORT}/setup`
/** Websites can't send this without asking first, and the extension never agrees. */
export const SETUP_HEADER = 'x-discord-notifications'

export type DiscordStatus =
  | { step: 'setup' }
  | { step: 'connecting' }
  /** Discord is showing its permission prompt */
  | { step: 'approve' }
  | { step: 'connected' }
  /** Trying again by itself, or waiting for new details */
  | { step: 'failed'; reason: string }

/** popups: whether BridgeThing has our overlay in use on a connected Car Thing */
export type SetupState = { discord: DiscordStatus; popups: boolean }

export type SetupRequest =
  | { action: 'save'; id: string; secret: string }
  | { action: 'retry' }
  /** Opens the Discord Developer Portal in the browser. The settings page can't open links itself. */
  | { action: 'portal' }
