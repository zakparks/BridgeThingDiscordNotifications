export type Part = { type: 'text'; text: string } | { type: 'emoji'; name: string; url: string }
export type Media = { url: string; width?: number; height?: number }

/** One notification, as shown on the device. */
export type Notice = {
  id: string
  app: string
  title: string
  body: string
  /** Epoch ms */
  time: number
  /** Only from Discord itself. Windows notifications carry plain text. */
  parts?: Part[]
  images?: Media[]
  avatar?: string
}

export type ViewState = {
  /** The notification to show over everything, if any */
  popup: Notice | null
  /** How many more pop-ups are waiting */
  queued: number
  /** Problem on the PC, in words the user can act on */
  problem: string | null
  /** The rest is only sent to the list page */
  items?: Notice[]
  /** What the user still has to do on the PC, if anything */
  todo?: 'overlay' | 'discord' | null
}

/** The overlay only needs pop-ups. The page also gets the message list. */
export type Role = 'overlay' | 'page'

export type ToDevice =
  | { type: 'state'; state: ViewState }
  /** Answer to 'picture'. data is a data: URL, or null if it couldn't be loaded. */
  | { type: 'picture'; url: string; data: string | null }

export type ToPc =
  /** Must come first. Answered with the full state. */
  | { type: 'hello'; role: Role }
  /** The device has no internet access of its own, so it asks the PC for each picture */
  | { type: 'picture'; url: string }
  /** The id stops a late or repeated press from closing the next pop-up */
  | { type: 'dismiss'; id: string }
  /** The user opened the pop-up. The device keeps showing it; nothing else pops up from this burst. */
  | { type: 'engage'; id: string }
  | { type: 'clear' }
  | { type: 'test' }

export const PORT = 47391

export const picturesIn = (n: Notice): string[] => [
  ...(n.avatar ? [n.avatar] : []),
  ...(n.images ?? []).map((i) => i.url),
  ...(n.parts ?? []).flatMap((p) => (p.type === 'emoji' ? [p.url] : []))
]
