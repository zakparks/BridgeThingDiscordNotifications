import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineExtension, type Device } from '@bridgething/extension'
import { PORT, type Notice, type Role, type ToDevice } from '../shared/types.ts'
import { startDiscordRpc } from './discordRpc.ts'
import { Hub } from './hub.ts'
import { Inbox } from './inbox.ts'
import { Pictures } from './pictures.ts'
import { readSettings, UNKNOWN } from './settings.ts'
import { startToastSource } from './toastSource.ts'

// Standard output belongs to BridgeThing. Log with ctx.log, never console.log.

const here = path.dirname(fileURLToPath(import.meta.url))
const bundled = (file: string) => [
  path.join(here, file), // installed
  path.join(here, '..', 'public', 'extension', file) // `bun run dev`
]

const picturesIn = (n: Notice): string[] => [
  ...(n.avatar ? [n.avatar] : []),
  ...(n.images ?? []).map((i) => i.url),
  ...(n.parts ?? []).flatMap((p) => (p.type === 'emoji' ? [p.url] : []))
]

let stops: (() => void | Promise<void>)[] = []

defineExtension({
  start(ctx) {
    const log = (message: string) => ctx.log.info(message)
    let settings = UNKNOWN
    /** While true, Discord itself sends us messages, so its Windows notifications are duplicates */
    let rpcLive = false
    let toastProblem: string | null = null
    let watchedApps = ''
    let stopToasts = () => {}

    const stateFor = (role: Role): ToDevice => {
      const { items, ...rest } = inbox.state()
      return { type: 'state', state: role === 'page' ? { ...rest, items } : rest }
    }
    const inbox = new Inbox(settings, () => hub.broadcast(stateFor))
    const pictures = new Pictures(log)
    const hub = new Hub(Number(process.env.DISCORD_NOTIFICATIONS_PORT) || PORT, {
      log,
      onMessage: (m, client) => {
        if (m.type === 'hello') client.send(stateFor(client.role!))
        else if (m.type === 'dismiss') inbox.dismiss(m.id)
        else if (m.type === 'engage') inbox.engage(m.id)
        else if (m.type === 'clear') inbox.clear()
        else if (m.type === 'test') add(testNotice())
        else if (m.type === 'picture') {
          // Only pictures from messages the device can see, so it can't make the PC fetch anything else.
          const { popup, items } = inbox.state()
          const known = [...items, ...(popup ? [popup] : [])].some((n) => picturesIn(n).includes(m.url))
          const loading = known ? pictures.get(m.url) : Promise.resolve(null)
          void loading.then((data) => client.send({ type: 'picture', url: m.url, data }))
        }
      }
    })

    const add = (notice: Notice, silent = false) => {
      // Start downloading now, so the pictures are ready when the device asks.
      if (!silent) for (const url of picturesIn(notice)) void pictures.get(url)
      inbox.add(notice, silent)
    }

    /** Windows notifications are only the backup while Discord itself is connected, so their problems can wait. */
    const showProblem = () => inbox.setProblem(rpcLive ? null : toastProblem)

    const watchWindows = (apps: string) => {
      if (apps === watchedApps) return
      watchedApps = apps
      stopToasts()
      stopToasts = startToastSource(bundled('toast-listener.ps1'), apps, {
        onNotice: (notice, existing) => {
          if (rpcLive && notice.app.toLowerCase().includes('discord')) return
          add(notice, existing)
        },
        onProblem: (problem) => {
          if (problem) ctx.log.warn(problem)
          toastProblem = problem
          showProblem()
        }
      })
    }

    const useSettingsOf = (device: Device) => {
      settings = readSettings(ctx.config(device))
      inbox.setSettings(settings)
      watchWindows(settings.apps)
    }
    ctx.on('device', (e) => {
      if (e.type === 'connected') useSettingsOf(e.device)
    })
    ctx.on('config', useSettingsOf)

    watchWindows(settings.apps)
    const stopRpc = startDiscordRpc(bundled('discord.env.example'), {
      onNotice: (notice) => add(notice),
      onLive: (live) => {
        rpcLive = live
        showProblem()
      },
      log: (message) => log(`Discord: ${message}`)
    })
    stops = [stopRpc, () => stopToasts(), () => inbox.stop(), () => hub.stop()]
  },
  async stop() {
    await Promise.all(stops.map((stop) => stop()))
  }
})

const testNotice = (): Notice => ({
  id: `test-${Date.now()}`,
  app: 'Discord',
  title: 'Test message (#general)',
  body: 'If you can read this on the Car Thing, pop-ups work.',
  time: Date.now()
})
