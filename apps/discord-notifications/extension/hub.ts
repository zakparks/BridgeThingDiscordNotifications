import { split } from '../shared/pieces.ts'
import { SETUP_HEADER } from '../shared/setup.ts'
import type { Role, ToDevice, ToPc } from '../shared/types.ts'

type Client = { role: Role | null; send: (message: ToDevice) => void }
type Handlers = {
  onMessage: (message: ToPc, client: Client) => void
  /** A request from the settings page: null to read the state, or something to do. Returns the answer. */
  onSetup: (body: unknown) => unknown
  /** A screen connected or left */
  onClients: () => void
  log: (message: string) => void
}
type Server = { shutdown(): Promise<void> }
declare const Deno: {
  serve(o: object, handler: (req: Request) => Response | Promise<Response>): Server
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

  private async setup(req: Request): Promise<Response> {
    // The header keeps out websites, and the exact host keeps out ones that point their own name at this PC.
    const trusted = req.headers.has(SETUP_HEADER) && req.headers.get('host') === `127.0.0.1:${this.port}`
    if (!trusted) return new Response(null, { status: 403 })
    try {
      const text = req.method === 'POST' ? await req.text() : 'null'
      if (text.length > 4096) return new Response(null, { status: 413 })
      return Response.json(this.h.onSetup(JSON.parse(text)))
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 400 })
    }
  }

  private accept(req: Request): Response | Promise<Response> {
    // Browsers send Origin and BridgeThing never does, so this keeps websites out.
    if (req.headers.has('origin')) return new Response(null, { status: 403 })
    if (new URL(req.url).pathname === '/setup') return this.setup(req)
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response(null, { status: 404 })
    const { socket, response } = Deno.upgradeWebSocket(req)
    const client: Client = {
      role: null,
      send: (message) => {
        if (socket.readyState !== WebSocket.OPEN) return
        for (const piece of split(message)) socket.send(piece)
      }
    }
    socket.onopen = () => this.clients.set(socket, client)
    const left = () => {
      if (this.clients.delete(socket)) this.h.onClients()
    }
    socket.onclose = left
    socket.onerror = left
    socket.onmessage = (e) => {
      try {
        const message = JSON.parse(String(e.data)) as ToPc
        if (message.type === 'hello') client.role = message.role === 'page' ? 'page' : 'overlay'
        if (client.role) this.h.onMessage(message, client)
        if (message.type === 'hello') this.h.onClients()
      } catch (err) {
        this.h.log(`ignored a message from the device: ${(err as Error).message}`)
      }
    }
    return response
  }

  has(role: Role): boolean {
    return [...this.clients.values()].some((c) => c.role === role)
  }

  /** Only to devices that have said hello */
  broadcast(messageFor: (role: Role) => ToDevice) {
    for (const c of this.clients.values()) if (c.role) c.send(messageFor(c.role))
  }

  async stop() {
    this.h.onClients = () => {}
    if (this.retry) clearTimeout(this.retry)
    for (const socket of this.clients.keys()) socket.close()
    this.clients.clear()
    // Waits for open connections, and a device that has gone quiet must not hold up closing.
    await Promise.race([this.server?.shutdown(), new Promise((r) => setTimeout(r, 500))])
  }
}
