// Runs the built extension, so build first. Uses an empty folder: it never signs in to Discord.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { connect, sleep, startExtension, until } from './fake-host.ts'

const PORT = 47392

/** What an HTTP client gets when it asks for a WebSocket with these headers */
const upgrade = (extra: string) =>
  new Promise<string>((resolve, reject) => {
    const s = net.connect(PORT, '127.0.0.1', () =>
      s.write(
        `GET / HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
          `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${btoa('sixteen byte key')}\r\n${extra}\r\n`
      )
    )
    s.once('data', (d) => {
      resolve(String(d).split('\r\n')[0])
      s.destroy()
    })
    s.once('error', reject)
  })

test('the built extension, from start to stop', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'discord-ext-'))
  // A folder where discord.env would be keeps the test from picking up real credentials.
  mkdirSync(path.join(dir, 'discord.env'))
  const ext = startExtension({ port: PORT, dir })
  try {
    await ext.ready()
    const overlay = await connect(PORT, 'overlay')
    const page = await connect(PORT, 'page')
    assert.equal(overlay.last().items, undefined)
    assert.deepEqual(page.last().items, [])

    // Before the settings are known, text stays hidden.
    page.send({ type: 'test' })
    await until('a pop-up', () => overlay.last().popup)
    assert.equal(overlay.last().popup!.body, 'New message')
    ext.plugIn()
    await until('the text', () => overlay.last().popup?.body.startsWith('If you can read this'))
    ext.setConfig('hideText', 'true')
    await until('hidden text', () => page.last().items?.[0].body === 'New message')
    ext.setConfig('hideText', null)

    // Switching apps rebuilds the overlay, which must get the same pop-up again.
    const id = overlay.last().popup!.id
    overlay.close()
    const second = await connect(PORT, 'overlay')
    assert.equal(second.last().popup?.id, id)
    second.send({ type: 'dismiss', id })
    await until('the pop-up to close', () => !second.last().popup)
    assert.equal(page.last().items!.length, 1)

    // It must not fetch addresses that aren't in a message.
    page.send({ type: 'picture', url: 'https://cdn.discordapp.com/embed/avatars/0.png' })
    await until('an answer', () => page.pictures.size)
    assert.deepEqual([...page.pictures.values()], [null])

    page.send({ type: 'clear' })
    await until('an empty list', () => page.last().items?.length === 0)

    assert.match(await upgrade(''), /101/)
    assert.match(await upgrade('Origin: https://example.com\r\n'), /403/)
    assert.equal((await fetch(`http://127.0.0.1:${PORT}/`).then((r) => (r.body?.cancel(), r))).status, 404)

    assert.equal(await ext.stop(), 0)
    assert.deepEqual(ext.badLines, [])
    page.close()
    second.close()
    await sleep(100)
  } finally {
    ext.kill()
    rmSync(dir, { recursive: true, force: true })
  }
})
