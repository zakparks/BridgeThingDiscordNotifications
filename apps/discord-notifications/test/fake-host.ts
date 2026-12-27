import { spawn } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { joiner } from '../shared/pieces.ts'
import type { Role, ToDevice, ToPc, ViewState } from '../shared/types.ts'

const BUNDLE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'extension', 'desktop.mjs')
const DEVICE = 'fake-device'

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Waits for something to be true, and fails with a readable message */
export async function until<T>(what: string, check: () => T | undefined | null | false, ms = 10000): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
    const value = check()
    if (value) return value
  }
  throw new Error(`timed out waiting for ${what}`)
}

/** Runs the built extension the way BridgeThing's desktop app does, with a pretend Car Thing. */
export function startExtension(o: { port: number; dir: string; onLog?: (line: string) => void }) {
  const logs: string[] = []
  const badLines: string[] = []
  let ready = false
  const child = spawn(process.execPath, ['run', '--no-prompt', '--allow-all', BUNDLE], {
    cwd: o.dir,
    env: {
      ...process.env,
      DENO_NO_PACKAGE_JSON: '1',
      DISCORD_NOTIFICATIONS_DIR: o.dir,
      DISCORD_NOTIFICATIONS_PORT: String(o.port)
    },
    stdio: ['pipe', 'pipe', 'inherit']
  })
  const exited = new Promise<number | null>((r) => child.on('exit', (code) => r(code)))
  const tell = (message: object) => child.stdin.write(JSON.stringify(message) + '\n')
  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const m = JSON.parse(line)
      if (m.t === 'ready') ready = true
      if (m.t === 'log') {
        logs.push(m.message)
        o.onLog?.(`${m.level}: ${m.message}`)
      }
    } catch {
      badLines.push(line)
    }
  })
  tell({
    t: 'hello',
    api: 1,
    webapp: { id: 'test', name: 'Discord Notifications', version: '0.0.0' },
    dataDir: o.dir
  })
  return {
    logs,
    badLines,
    ready: () => until('the extension to be ready', () => ready),
    plugIn: (config: Record<string, string> = {}) =>
      tell({ t: 'device.connected', device: DEVICE, name: 'Fake Car Thing', config, active: false }),
    setConfig: (key: string, value: string | null) => tell({ t: 'config.changed', device: DEVICE, key, value }),
    kill: () => child.kill(),
    /** Resolves with the exit code */
    async stop() {
      tell({ t: 'stop' })
      return await Promise.race([
        exited,
        sleep(5000).then(() => {
          child.kill()
          return 'did not exit'
        })
      ])
    }
  }
}

/** The device's end of the connection, without BridgeThing in between */
export async function connect(port: number, role: Role) {
  const states: ViewState[] = []
  const pictures = new Map<string, string | null>()
  let largest = 0
  const socket = await open(port)
  const read = joiner<ToDevice>((m) => {
    if (m.type === 'state') states.push(m.state)
    else pictures.set(m.url, m.data)
  })
  socket.onmessage = (e) => {
    largest = Math.max(largest, new TextEncoder().encode(String(e.data)).length)
    read(String(e.data))
  }
  const send = (m: ToPc) => socket.send(JSON.stringify(m))
  send({ type: 'hello', role })
  await until('the first state', () => states.length)
  return {
    states,
    pictures,
    send,
    last: () => states[states.length - 1],
    largest: () => largest,
    close: () => socket.close()
  }
}

async function open(port: number): Promise<WebSocket> {
  for (let i = 0; ; i++) {
    // Deno's WebSocket sends no Origin header, like BridgeThing's tunnel.
    const socket = new WebSocket(`ws://127.0.0.1:${port}/`)
    const ok = await new Promise((r) => {
      socket.onopen = () => r(true)
      socket.onerror = () => r(false)
    })
    if (ok) return socket
    if (i === 50) throw new Error("the extension isn't listening")
    await sleep(100)
  }
}
