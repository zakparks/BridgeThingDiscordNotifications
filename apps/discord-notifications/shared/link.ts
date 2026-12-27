import type { BridgethingClient } from '@bridgething/client'
import { joiner } from './pieces.ts'
import { PORT, type Role, type ToDevice, type ToPc } from './types.ts'

/** The device's end of the connection to the extension on the PC. Reconnects by itself. */
export function link(
  client: BridgethingClient,
  role: Role,
  onMessage: (message: ToDevice) => void,
  onLive: (live: boolean) => void
): (message: ToPc) => void {
  let id = ''
  let live = false
  let delay = 500
  let retry: ReturnType<typeof setTimeout> | undefined
  let read = (_raw: string) => {}

  const newReader = () => {
    let newest = 0
    return joiner<ToDevice>((message, number) => {
      if (message.type === 'state') {
        if (number < newest) return // overtaken by a newer state
        newest = number
      }
      onMessage(message)
    })
  }

  const down = () => {
    id = ''
    if (live) onLive(false)
    live = false
  }
  const again = () => {
    down()
    clearTimeout(retry)
    retry = setTimeout(open, delay)
    delay = Math.min(delay * 2, 5000)
  }
  const send = (message: ToPc) => {
    if (live) void client.net.wsSend({ connectionId: id, frame: { type: 'text', data: JSON.stringify(message) } })
  }

  async function open() {
    clearTimeout(retry)
    const mine = crypto.randomUUID()
    id = mine
    read = newReader()
    const ok = await client.net
      .wsOpen({ connectionId: mine, url: `ws://127.0.0.1:${PORT}/`, protocols: null, headers: null })
      .then((r) => r.ok, () => false)
    if (id !== mine) return
    if (!ok) return again()
    live = true
    delay = 500
    onLive(true)
    send({ type: 'hello', role })
  }

  client.net.onWsMessage((m) => {
    if (m.connectionId === id && m.frame.type === 'text') read(m.frame.data)
  })
  client.net.onWsClosed((m) => {
    if (m.connectionId === id) again()
  })
  client.on((e) => {
    if (e.type === 'open') void open()
    if (e.type === 'close') {
      clearTimeout(retry)
      down()
    }
  })
  return send
}
