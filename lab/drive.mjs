// Drives the pretend Car Thing's screen and checks what is on it. Exits with 1 if anything is wrong.
import { Buffer } from 'node:buffer'
import { readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const target = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let n = 0
const waiting = new Map()
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  waiting.get(m.id)?.(m.result ?? {})
  waiting.delete(m.id)
}
const cdp = (method, params = {}) =>
  new Promise((r) => {
    waiting.set(++n, r)
    ws.send(JSON.stringify({ id: n, method, params }))
  })
await cdp('Emulation.setDeviceMetricsOverride', { width: 800, height: 480, deviceScaleFactor: 1, mobile: false })

const page = async (expression) =>
  (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value
const shot = async (name) => {
  await sleep(250) // the arrival animation
  writeFileSync(`/out/${name}.png`, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
}

/** The overlay lives in a closed shadow root, which only the debugger can look into. */
async function overlay() {
  const { root } = await cdp('DOM.getDocument', { depth: -1, pierce: true })
  const out = { popup: false, viewer: false, text: '', images: [] }
  const walk = (node, inside) => {
    const attrs = node.attributes ?? []
    const get = (k) => attrs[attrs.indexOf(k) + 1]
    const classes = attrs.includes('class') ? get('class').split(' ') : []
    if (node.nodeName === 'STYLE') return
    if (classes.includes('popups')) inside = true
    if (inside) {
      if (classes.includes('popup')) out.popup = true
      if (classes.includes('viewer')) out.viewer = true
      if (node.nodeName === '#text') out.text += node.nodeValue
      if (node.nodeName === 'IMG') out.images.push(node.nodeId)
    }
    for (const c of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) walk(c, inside)
  }
  if (root) walk(root, false)
  const loaded = []
  for (const nodeId of out.images) {
    const { object } = await cdp('DOM.resolveNode', { nodeId })
    if (!object) continue
    const r = await cdp('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){return this.naturalWidth}', returnByValue: true })
    loaded.push(r.result?.value)
  }
  return { ...out, images: loaded }
}

let failed = 0
const check = (what, ok, detail = '') => {
  if (!ok) failed++
  console.log(ok ? 'ok   ' : 'FAIL ', what, detail)
}
/** Waits for a check to come true. Returns how long it took, or null. */
async function until(test, ms = 8000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(10)) if (await test()) return Date.now() - t0
  return null
}
const expect = async (what, test, ms) => {
  const took = await until(test, ms)
  check(what, took !== null, took === null ? JSON.stringify(await overlay()) : `(${took} ms)`)
}
const key = async (k, vk) => {
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk })
}
const enter = () => key('Enter', 13)
const back = () => key('Escape', 27)
async function tap(x, y) {
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await sleep(50)
}
const tapOn = async (selector) => {
  const [x, y] = await page(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`)
  await tap(x, y)
}
const seen = () => page(`document.getElementById('seen')?.textContent ?? 'not the other app'`)
const popup = async (text) => { const o = await overlay(); return o.popup && o.text.includes(text) }
const nothing = async () => { const o = await overlay(); return !o.popup && !o.viewer }

let id = 0
const cdn = 'https://cdn.discordapp.com/attachments/1/2/'
const message = (title, content, picture) =>
  fetch('http://127.0.0.1:47400/', {
    method: 'POST',
    body: JSON.stringify({
      title, body: content, icon_url: 'https://cdn.discordapp.com/avatars/1/avatar.png',
      message: {
        id: String(++id), content, timestamp: new Date().toISOString(),
        attachments: picture ? [{ filename: 'a.png', content_type: 'image/png', url: `${cdn}${picture}.png?n=${id}`, width: 800, height: 600 }] : []
      }
    })
  })

const setup = async (body) =>
  (await fetch('http://127.0.0.1:47391/setup', { method: body ? 'POST' : 'GET', headers: { 'x-discord-notifications': '1' }, body: body && JSON.stringify(body) })).json()
const step = async () => (await setup().catch(() => null))?.discord.step

console.log('\nFirst-time setup')
await expect('it asks to be set up', async () => (await step()) === 'setup', 15000)
await setup({ action: 'save', id: '100000000000000000', secret: 'wrong-secret' })
await expect('it waits for approval in Discord', async () => (await step()) === 'approve')
await expect('a wrong secret is reported', async () => /invalid_client/.test((await setup()).discord.reason))
await sleep(6000)
check('and still is after trying again', /invalid_client/.test((await setup()).discord.reason))
await setup({ action: 'save', id: '100000000000000000', secret: 'right-secret' })
await expect('the right one connects', async () => (await step()) === 'connected')
await expect('Discord is connected', async () => (await (await fetch('http://127.0.0.1:47400/')).text()) === '1', 15000)
await expect('another app is on screen', async () => (await seen()) === '')
await sleep(1500)

console.log('\nPop-up over another app')
await message('Sam', 'Game night? <:party:1001> <tags> & ünïcode')
await expect('text pops up', () => popup('Game night?'))
await expect('avatar and emoji load', async () => { const { images } = await overlay(); return images.length === 2 && images.every(Boolean) })
await shot('popup')
await enter()
await expect('dial press closes it', nothing)
await message('Maya', 'The lake', 'photo')
await expect('picture message pops up', async () => (await popup('The lake')) && (await overlay()).images.filter(Boolean).length === 2)
await shot('picture')
await back()
await expect('back button closes it', nothing)
await message('Maya', 'Tap me')
await expect('pops up again', () => popup('Tap me'))
await tap(400, 300)
await expect('tap closes it', nothing)
await message('Maya', 'The lake', 'photo')
await expect('picture message pops up', async () => (await popup('The lake')) && (await overlay()).images.filter(Boolean).length === 2)
await tap(120, 300)
await expect('tapping the picture opens it full screen', async () => { const o = await overlay(); return o.viewer && !o.popup && o.images[0] > 0 })
await shot('fullscreen')
await sleep(9000)
check('it stays open past the pop-up time', (await overlay()).viewer)
await back()
await expect('back button closes it', nothing)
check('the app underneath noticed none of this', (await seen()) === '', await seen())
await enter()
await back()
check('with no pop-up, buttons reach the app', /keydown:Enter keyup:Enter keydown:Escape keyup:Escape/.test(await seen()), await seen())

console.log('\nSeveral at once')
for (const t of ['one', 'two', 'three']) await message('Jo', `message ${t}`)
await expect('the first one shows, with two waiting', async () => (await popup('message one')) && (await popup('2 more')))
await enter()
await expect('then the second', () => popup('message two'))
await expect('which closes by itself after 8 seconds', () => popup('message three'), 9500)

console.log('\nSwitching apps during a pop-up')
writeFileSync('/tmp/switch', 'app')
await expect('our list opens', () => page(`!!document.querySelector('.list')`), 10000)
await expect('the pop-up is redrawn over it', () => popup('message three'))
await shot('switched')
await enter()
await expect('dial press closes it', nothing)
check('and does not open anything in the list', (await page(`document.querySelectorAll('.screen .layer').length`)) === 0)

console.log('\nThe message list')
await expect('all messages are listed', async () => (await page(`document.querySelectorAll('.row').length`)) === 7)
await expect('its pictures load', () => page(`(()=>{const i=[...document.querySelectorAll('.row img')];return i.length===10&&i.every(x=>x.naturalWidth)})()`))
await shot('list')
const wheel = (deltaX) => cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 240, deltaX, deltaY: 0 })
await wheel(120)
await expect('the dial scrolls down', async () => (await page(`document.querySelector('.list').scrollTop`)) === 90)
await wheel(-120)
await expect('and back up', async () => (await page(`document.querySelector('.list').scrollTop`)) === 0)
await page(`[...document.querySelectorAll('.row')].find(r=>r.querySelector('.thumb')).id='pic'; document.getElementById('pic').scrollIntoView()`)
await tapOn('#pic .row-text')
await expect('tapping a message opens it', () => page(`!!document.querySelector('.screen .popup-image')`))
await tapOn('.popup-image')
await expect('tapping its picture opens it full screen', () => page(`!!document.querySelector('.screen .viewer-image')`))
await message('Sam', 'Are you there?')
await expect('a new message still pops up on top', () => popup('Are you there?'))
await enter()
await expect('dial press closes the pop-up', nothing)
check('but leaves the picture open', await page(`!!document.querySelector('.screen .viewer-image')`))
await back()
await expect('back button returns to the list', async () => (await page(`document.querySelectorAll('.screen .layer').length`)) === 0)
await tapOn('.bar .action')
await expect('Clear empties the list', () => page(`document.body.innerText.includes('No new messages')`))
await shot('empty')
await tapOn('.empty .action')
await expect('Send a test pops up', () => popup('pop-ups work'))
await enter()
await expect('dial press closes it', nothing)

console.log('\nMany quick bursts')
// BridgeThing sometimes delivers messages out of order, which used to leave an old state on screen.
let late = 0
for (let i = 0; i < 150; i++) {
  for (const t of ['first', 'second', 'third']) await message('Jo', `${t} ${i}.`)
  if ((await until(async () => (await popup(`first ${i}.`)) && (await popup('2 more')), 1000)) === null) late++
  for (const t of ['first', 'second', 'third']) {
    if ((await until(() => popup(`${t} ${i}.`), 1000)) === null) late++
    await enter()
  }
  if ((await until(nothing, 1000)) === null) late++
}
check('150 bursts of three all show correctly', late === 0, `(${late} wrong)`)

console.log('\nLarge pictures')
const drops = () => (readFileSync('/out/desktop.log', 'utf8').match(/disconnect|MessageTooLong|link (lost|closed)/gi) ?? []).length
const before = drops()
for (let i = 1; i <= 5; i++) await message('Maya', `big ${i}`, 'big')
for (let i = 1; i <= 5; i++) {
  await expect(`large picture ${i} shows`, async () => (await popup(`big ${i}`)) && (await overlay()).images.some((w) => w > 1000))
  await enter()
}
await expect('all closed', nothing)
check('the connection never dropped', drops() === before, `(${before} before, ${drops()} after)`)

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED')
process.exit(failed ? 1 : 0)
