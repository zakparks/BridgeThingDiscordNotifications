// Runs the built extension with a pretend Car Thing, and reports what arrives on it.
//   bun run pc-test [seconds] [--sign-in-copy]
// Prints no names or message text. --sign-in-copy borrows the DeskThing version's sign-in for this
// run through a temporary copy, instead of asking for permission in Discord.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { connect, sleep, startExtension } from '../test/fake-host.ts'

const PORT = 47393
const args = process.argv.slice(2)
const seconds = Number(args.find((a) => /^\d+$/.test(a)) ?? 60)
const local = path.join(os.homedir(), 'AppData', 'Local')
const copy = args.includes('--sign-in-copy')
const dir = copy ? mkdtempSync(path.join(os.tmpdir(), 'discord-pc-test-')) : path.join(local, 'bridgething-discord-notifications')
const t0 = Date.now()
const say = (...a: unknown[]) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a)

try {
  if (copy) for (const f of ['discord.env', 'token.json']) copyFileSync(path.join(local, 'deskthing-discord-notifications', f), path.join(dir, f))
  const ext = startExtension({ port: PORT, dir, onLog: say })
  await ext.ready()
  ext.plugIn({ apps: 'Discord,Windows PowerShell' })
  const overlay = await connect(PORT, 'overlay')
  let shown = ''
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(50)) {
    const { popup, queued, problem } = overlay.last()
    if (problem) say('problem:', problem)
    if (!popup || popup.id === shown) continue
    shown = popup.id
    const emoji = (popup.parts ?? []).flatMap((p) => (p.type === 'emoji' ? [p.url] : []))
    const images = (popup.images ?? []).map((i) => i.url)
    say(`POP-UP from ${popup.app}: title ${popup.title.length} chars, text ${popup.body.length} chars, ${queued} waiting`)
    const asked = Date.now()
    const urls = { avatar: popup.avatar ? [popup.avatar] : [], emoji, picture: images }
    for (const [what, list] of Object.entries(urls)) {
      for (const url of list) {
        overlay.send({ type: 'picture', url })
        while (!overlay.pictures.has(url)) await sleep(5)
        const data = overlay.pictures.get(url)
        say(`  ${what}: ${data ? `${data.slice(5, data.indexOf(';'))}, ${data.length} chars` : 'FAILED'}, ${Date.now() - asked} ms`)
      }
    }
  }
  say('largest single message:', overlay.largest(), 'bytes')
  say('exit code:', await ext.stop(), ' stray output lines:', ext.badLines.length)
} finally {
  if (copy) rmSync(dir, { recursive: true, force: true })
}
process.exit(0)
