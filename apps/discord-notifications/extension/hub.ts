import { split } from '../shared/pieces.ts'
import type { Role, ToDevice, ToPc } from '../shared/types.ts'

type Client = { role: Role | null; send: (message: ToDevice) => void }
type Handlers = {
  onMessage: (message: ToPc, client: Client) => void
  log: (message: string) => void
}
type Server = { shutdown(): Promise<void> }
declare const Deno: {
  serve(o: object, handler: (req: Request) => Response): Server
  upgradeWebSocket(req: Request): { socket: WebSocket; response: Response }
}

const RETRY_MS = 3000

/**
 * The connection to the Car Thing. BridgeThing only delivers an extension's own messages while its
 * app is on screen, but it lets the overlay open a WebSocket to the PC, which works over any app.
 */
export class Hub {
  private clients = new Map<WebSocket, Client>()
  private server: Server | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private port: number
  private h: Handlers

  constructor(port: number, h: Handlers) {
    this.port = port
    this.h = h
    this.listen()
  }

  private listen() {
    try {
      this.server = Deno.serve({ port: this.port, hostname: '127.0.0.1', onListen() {} }, (req) => this.accept(req))
      this.h.log(`listening on 127.0.0.1:${this.port}`)
    } catch (e) {
      // After an update, the old copy can still hold the port for a moment.
      this.h.log(`can't listen on port ${this.port}, trying again: ${(e as Error).message}`)
      this.retry = setTimeout(() => this.listen(), RETRY_MS)
    }
  }

  private accept(req: Request): Response {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response(null, { status: 404 })
    // Browsers always send Origin and BridgeThing never does, so this keeps websites out.
    if (req.headers.has('origin')) return new Response(null, { status: 403 })
    const { socket, response } = Deno.upgradeWebSocket(req)
    const client: Client = {
      role: null,
      send: (message) => {
        if (socket.readyState !== WebSocket.OPEN) return
        for (const piece of split(message)) socket.send(piece)
      }
    }
    socket.onopen = () => this.clients.set(socket, client)
    socket.onclose = () => this.clients.delete(socket)
    socket.onerror = () => this.clients.delete(socket)
    socket.onmessage = (e) => {
      try {
        const message = JSON.parse(String(e.data)) as ToPc
        if (message.type === 'hello') client.role = message.role === 'page' ? 'page' : 'overlay'
        if (client.role) this.h.onMessage(message, client)
      } catch (err) {
        this.h.log(`ignored a message from the device: ${(err as Error).message}`)
      }
    }
    return response
  }

  /** Only to devices that have said hello */
  broadcast(messageFor: (role: Role) => ToDevice) {
    for (const c of this.clients.values()) if (c.role) c.send(messageFor(c.role))
  }

  async stop() {
    if (this.retry) clearTimeout(this.retry)
    for (const socket of this.clients.keys()) socket.close()
    this.clients.clear()
    // Waits for open connections, and a device that has gone quiet must not hold up closing.
    await Promise.race([this.server?.shutdown(), new Promise((r) => setTimeout(r, 500))])
  }
}
