/**
 * BridgeThing drops its whole connection to the Car Thing when one message is over 1 MiB,
 * so everything sent to the device is split into small pieces.
 */
const PIECE_CHARS = 64 * 1024

/** g numbers the messages in the order they were sent, i is the piece's place in its message */
type Piece = { g: number; i: number; n: number; d: string }

let group = 0

export function split(message: unknown): string[] {
  const text = JSON.stringify(message)
  const n = Math.ceil(text.length / PIECE_CHARS)
  const g = ++group
  return Array.from({ length: n }, (_, i) => {
    const piece: Piece = { g, i, n, d: text.slice(i * PIECE_CHARS, (i + 1) * PIECE_CHARS) }
    return JSON.stringify(piece)
  })
}

/**
 * Pieces and messages can arrive out of order, because BridgeThing's daemon handles each in its own
 * task. onMessage gets the message's number, to tell which of two is newer.
 * Use a new joiner for every connection, so half a message is never completed by the next.
 */
export function joiner<T>(onMessage: (message: T, number: number) => void): (raw: string) => void {
  const groups = new Map<number, { parts: string[]; missing: number }>()
  return (raw) => {
    const { g, i, n, d } = JSON.parse(raw) as Piece
    const entry = groups.get(g) ?? { parts: [], missing: n }
    groups.set(g, entry)
    if (entry.parts[i] !== undefined) return
    entry.parts[i] = d
    if (--entry.missing) return
    groups.delete(g)
    onMessage(JSON.parse(entry.parts.join('')) as T, g)
  }
}
