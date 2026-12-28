import { spawn } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineExtension, type Device } from '@bridgething/extension'
import type { DiscordStatus, SetupRequest, SetupState } from '../shared/setup.ts'
import { PORT, picturesIn, type Notice, type Role, type ToDevice } from '../shared/types.ts'
import { saveCredentials, startDiscordRpc } from './discordRpc.ts'
import { Hub } from './hub.ts'
import { Inbox } from './inbox.ts'
import { Pictures } from './pictures.ts'
import { readSettings, UNKNOWN } from './settings.ts'
import { startToastSource } from './toastSource.ts'

// Standard output belongs to BridgeThing. Log with ctx.log, never console.log.

const here = path.dirname(fileURLToPath(import.meta.url))
const PORTAL = 'https://discord.com/developers/applications'
const bundled = (file: string) => [
  path.join(here, file), // installed
  path.join(here, '..', 'public', 'extension', file) // `bun run dev`
]

let stops: (() => void | Promise<void>)[] = []

defineExtension({
  start(ctx) {
    const log = (message: string) => ctx.log.info(message)
    let settings = UNKNOWN
    let discord: DiscordStatus = { step: 'connecting' }
    /** While true, Discord itself sends us messages, so its Windows notifications are duplicates */
    const rpcLive = () => discord.step === 'connected'
    let stopRpc = () => {}
    let toastProblem: string | null = null
    let watchedApps = ''
    let stopToasts = () => {}

    const stateFor = (role: Role): ToDevice => {
      const { items, ...rest } = inbox.state()
      if (role !== 'page') return { type: 'state', state: rest }
      const todo = settings.popups && !hub.has('overlay') ? 'overlay' : discord.step === 'setup' ? 'discord' : null
      return { type: 'state', state: { ...rest, items, todo } }
    }
    const inbox = new Inbox(settings, () => hub.broadcast(stateFor))
    const pictures = new Pictures(log)
    const hub = new Hub(Number(process.env.DISCORD_NOTIFICATIONS_PORT) || PORT, {
      log,
      onClients: () => hub.broadcast(stateFor),
      onSetup: (body) => setup(body as SetupRequest | null),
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
    const showProblem = () => inbox.setProblem(rpcLive() ? null : toastProblem)

    const watchWindows = (apps: string) => {
      if (apps === watchedApps) return
      watchedApps = apps
      stopToasts()
      stopToasts = startToastSource(bundled('toast-listener.ps1'), apps, {
        onNotice: (notice, existing) => {
          if (rpcLive() && notice.app.toLowerCase().includes('discord')) return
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
    const connectDiscord = () => {
      stopRpc()
      stopRpc = startDiscordRpc(bundled('discord.env.example'), {
        onNotice: (notice) => add(notice),
        onStatus: (status) => {
          discord = status
          showProblem()
          hub.broadcast(stateFor)
        },
        log: (message) => log(`Discord: ${message}`)
      })
    }
    connectDiscord()

    /** Requests from the settings page */
    const setup = (request: SetupRequest | null): SetupState => {
      if (request?.action === 'save') {
        const wrong = saveCredentials(String(request.id).trim(), String(request.secret).trim())
        if (wrong) throw new Error(wrong)
        connectDiscord()
      } else if (request?.action === 'retry') connectDiscord()
      else if (request?.action === 'portal') {
        // A fixed address, so nothing else can be opened this way.
        spawn('rundll32.exe', ['url.dll,FileProtocolHandler', PORTAL], { stdio: 'ignore' }).on('error', (e) => log(e.message))
      }
      return { discord, popups: hub.has('overlay') }
    }
    stops = [() => stopRpc(), () => stopToasts(), () => inbox.stop(), () => hub.stop()]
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
