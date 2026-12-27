import process from 'node:process'
import { Buffer } from 'node:buffer'
import { readFileSync, writeFileSync } from 'node:fs'
const sleep = ms => new Promise(r => setTimeout(r, ms))
const ext = async (p, body) => (await fetch('http://127.0.0.1:47391' + p, { method: body ? 'POST' : 'GET', body })).text()
const events = async () => JSON.parse(await ext('/events'))
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(t => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
let n = 0; const wait = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m.error); wait.delete(m.id) }
const cdp = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const js = async x => (await cdp('Runtime.evaluate', { expression: x, returnByValue: true })).result?.value
const shot = async f => writeFileSync('/lab/' + f, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
const key = async (k, vk) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk }) }
const state = () => js(`JSON.stringify({page:document.querySelector('h1')?.textContent,keys:document.getElementById('keys')?.textContent,overlay:{...document.getElementById('lab-host')?.dataset}})`)
const until = async (type, from) => { for (let i = 0; i < 80; i++) { const e = (await events()).slice(from).find(e => e.type === type); if (e) return e; await sleep(100) } return 'NEVER ' + type }
console.log('1 other app on screen', page.url, await state())
let c = (await events()).length
await ext('/forward'); await sleep(800); console.log('1b forward to backgrounded app:', JSON.parse(await state()).overlay.forward ?? 'DROPPED')
for (const [name, file] of [['small', '/tmp/small.png'], ['large', '/tmp/large.png']]) {
  c = (await events()).length
  console.log('2 popup', name, await ext('/popup?id=' + name, readFileSync(file)), JSON.stringify(await until('painted', c)))
  await sleep(200); await shot(name + '.png'); console.log('  ', await state())
  c = (await events()).length
  if (name === 'small') await key('Enter', 13)
  else for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: 400, y: 240, button: 'left', clickCount: 1 })
  console.log('3 dismiss', JSON.stringify(await until('dismissed', c)), await state())
}
await key('Enter', 13); console.log('4 key with no popup goes to app', await state())
c = (await events()).length
writeFileSync('/tmp/switch', 'app'); console.log('5 switched app, tunnel reopened:', JSON.stringify(await until('ws-open', c)))
await sleep(1000); c = (await events()).length
await ext('/popup?id=again', readFileSync('/tmp/small.png')); console.log('  popup over list page', JSON.stringify(await until('painted', c)), await state())
await key('Escape', 27)
c = (await events()).length
for (let i = 0; i < 10; i++) await ext('/popup?id=burst' + i, readFileSync('/tmp/large.png'))
await until('nothing', 1e9); const ev = (await events()).slice(c)
console.log('  burst of ten 1 MB pictures: painted', ev.filter(e => e.type === 'painted').length, 'link drops', ev.filter(e => /disconnected|close/.test(e.type)).length, await state())
const bad = await fetch('http://127.0.0.1:47391/events'); console.log('6 plain http', bad.status)
await js(`new Promise(r=>{const w=new WebSocket('ws://127.0.0.1:47391/');w.onerror=()=>r('refused');w.onopen=()=>r('OPENED')})`)
await sleep(500); console.log('  website socket:', JSON.stringify((await events()).filter(e => e.type === 'refused-origin')))
console.log('all events', JSON.stringify((await events()).map(({ at, ...e }) => e)))
process.exit(0)
