import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Inbox } from '../extension/inbox.ts'
import { readSettings } from '../extension/settings.ts'
import { toNotice } from '../extension/toastSource.ts'
import { joiner, split } from '../shared/pieces.ts'
import type { Notice } from '../shared/types.ts'

const note = (id: string): Notice => ({ id, app: 'Discord', title: `T${id}`, body: `B${id}`, time: Number(id) })

function setup(over: Partial<{ popups: boolean; popupSeconds: number; hideText: boolean }> = {}) {
  let changes = 0
  const inbox = new Inbox({ popups: true, popupSeconds: 60, hideText: false, ...over }, () => changes++)
  return { inbox, popup: () => inbox.state().popup?.id, changes: () => changes }
}

test('shows a burst one at a time', () => {
  const { inbox, popup } = setup()
  for (const id of ['1', '2', '3']) inbox.add(note(id))
  assert.equal(popup(), '1')
  assert.equal(inbox.state().queued, 2)
  inbox.dismiss('1')
  assert.equal(popup(), '2')
  inbox.dismiss('1') // a second press for the first one
  assert.equal(popup(), '2')
  inbox.stop()
})

test('a pop-up closes by itself, and the next one gets its own full time', async () => {
  const { inbox, popup } = setup({ popupSeconds: 0.1 })
  inbox.add(note('1'))
  inbox.add(note('2'))
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(popup(), '2')
  await new Promise((r) => setTimeout(r, 100))
  assert.equal(popup(), undefined)
  assert.equal(inbox.state().items.length, 2)
})

test('opening a pop-up drops the rest of the burst but keeps it in the list', () => {
  const { inbox, popup } = setup()
  for (const id of ['1', '2', '3']) inbox.add(note(id))
  inbox.engage('1')
  assert.equal(popup(), undefined)
  assert.deepEqual(inbox.state().items.map((i) => i.id), ['3', '2', '1'])
  inbox.add(note('4'))
  assert.equal(popup(), '4')
  inbox.stop()
})

test('old messages, duplicates and switched-off pop-ups only go in the list', () => {
  const a = setup()
  a.inbox.add(note('1'), true)
  a.inbox.add(note('1'))
  assert.equal(a.popup(), undefined)
  assert.equal(a.inbox.state().items.length, 1)
  const b = setup({ popups: false })
  b.inbox.add(note('1'))
  assert.equal(b.popup(), undefined)
})

test('hidden text never leaves the PC', () => {
  const { inbox } = setup({ hideText: true })
  inbox.add({ ...note('1'), parts: [{ type: 'text', text: 'B1' }], images: [{ url: 'https://B1' }] })
  assert.ok(!JSON.stringify(inbox.state()).includes('B1'))
  inbox.stop()
})

test('settings fall back to the defaults in the manifest', () => {
  assert.deepEqual(readSettings({}), { popups: true, popupSeconds: 8, hideText: false, apps: 'Discord' })
  assert.deepEqual(readSettings({ popups: 'false', popupSeconds: '99', hideText: 'true', apps: ' ' }), {
    popups: false, popupSeconds: 30, hideText: true, apps: 'Discord'
  })
})

test('large messages survive being split, mixed together and full of awkward characters', () => {
  const a = { text: '"\\🎉é\n'.repeat(60000) }
  const b = { text: 'b'.repeat(200000) }
  const [pa, pb] = [split(a), split(b)]
  for (const p of [...pa, ...pb]) assert.ok(new TextEncoder().encode(p).length < 512 * 1024)
  const seen: unknown[] = []
  const read = joiner((m) => seen.push(m))
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) for (const p of [pa[i], pb[i]]) if (p) read(p)
  assert.equal(seen.length, 2)
  assert.deepEqual(seen.find((m) => (m as typeof a).text.length === a.text.length), a)
  assert.ok(seen.some((m) => (m as typeof b).text === b.text))
})

test('messages keep their number, so an overtaken one can be recognised', () => {
  const seen: [unknown, number][] = []
  const read = joiner((m, number) => seen.push([m, number]))
  const [older, newer] = [split('older'), split('newer')]
  for (const p of [...newer, ...older]) read(p)
  assert.deepEqual(seen.map(([m]) => m), ['newer', 'older'])
  assert.ok(seen[0][1] > seen[1][1])
})

test('maps Windows notification text to title and body', () => {
  const base = { type: 'toast', id: 'x', app: 'Discord', time: 1, existing: false } as const
  assert.deepEqual(toNotice({ ...base, texts: ['Ann (#general)', 'hi', ''] }), {
    id: 'x', app: 'Discord', title: 'Ann (#general)', body: 'hi', time: 1
  })
  assert.equal(toNotice({ ...base, texts: [] }).title, 'Discord')
})
