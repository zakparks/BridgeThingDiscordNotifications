import type { BridgethingClient } from '@bridgething/client'
/** One WebSocket to the extension on the PC, tunnelled through the companion app. Reconnects. */
export function link(client: BridgethingClient, onMessage: (m: any) => void, note: (s: string) => void) {
  const parts = new Map<string, string[]>()
  let id = '', delay = 500
  const again = () => { id = ''; setTimeout(open, delay); delay = Math.min(delay * 2, 5000) }
  client.net.onWsMessage(m => { if (m.connectionId === id && m.frame.type === 'text') {
    const c = JSON.parse(m.frame.data); const a = parts.get(c.g) ?? []; parts.set(c.g, a); a[c.i] = c.d
    if (a.filter(x => x !== undefined).length === c.n) { parts.delete(c.g); onMessage(JSON.parse(a.join(''))) }
  } })
  client.net.onWsClosed(m => { if (m.connectionId === id) { note('closed'); again() } })
  async function open() {
    const mine = crypto.randomUUID(); id = mine
    const r = await client.net.wsOpen({ connectionId: mine, url: 'ws://127.0.0.1:47391/', protocols: null, headers: null } as any)
    if (r.ok) { delay = 500; note('open') } else { note('failed ' + JSON.stringify((r as any).error)); again() }
  }
  client.on((e: any) => { if (e.type === 'open') { void open() } if (e.type === 'close') id = '' })
  return (o: unknown) => client.net.wsSend({ connectionId: id, frame: { type: 'text', data: JSON.stringify(o) } } as any)
}
