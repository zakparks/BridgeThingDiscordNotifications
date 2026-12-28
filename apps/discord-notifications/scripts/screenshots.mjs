// Renders the pictures for the README and the store: the app's real screens at 800x480, with made-up
// messages and drawn pictures. Usage: bun run screenshots (needs Chrome; set CHROME if it isn't found)
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { build } from 'esbuild'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(APP, 'screenshots')

const face = (bg, skin) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" width="72" height="72">
<rect width="72" height="72" fill="${bg}"/><circle cx="36" cy="30" r="14" fill="${skin}"/><path d="M10 72a26 24 0 0 1 52 0z" fill="${skin}"/></svg>`
const ART = {
  maya: face('#e36b5d', '#ffe3d3'),
  sam: face('#2f9e8f', '#d9fff5'),
  jo: face('#d99a2b', '#fff1d0'),
  party: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96"><path d="M9 20 7 5l11 7h12l11-7-2 15a17 17 0 1 1-30 0z" fill="#f5a742"/>
<circle cx="18" cy="26" r="3" fill="#33251a"/><circle cx="30" cy="26" r="3" fill="#33251a"/><path d="M18 33q6 6 12 0" fill="none" stroke="#33251a" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  lake: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480" width="800" height="480"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#2d3a78"/><stop offset=".6" stop-color="#e58a6b"/><stop offset="1" stop-color="#ffd59a"/></linearGradient>
<linearGradient id="w" x2="0" y2="1"><stop stop-color="#d98a72"/><stop offset="1" stop-color="#26346b"/></linearGradient></defs><rect width="800" height="310" fill="url(#s)"/><circle cx="520" cy="235" r="42" fill="#fff0c4"/>
<path d="M0 310 130 150l95 95 120-150 165 215z" fill="#4b4a7d"/><path d="m345 95 42 55-28-8-18 18-24-20z" fill="#f6ece8"/><path d="m400 310 150-120 90 70 70-50 90 100z" fill="#35386b"/>
<rect y="310" width="800" height="170" fill="url(#w)"/><path d="M485 330h70M465 352h110M490 374h60M475 396h90" stroke="#ffe9bd" stroke-width="6" stroke-linecap="round" opacity=".7"/>
<path d="M0 480V270l22-50 22 50 18-70 26 80 20-40 30 100 40 60 60 80z" fill="#171c3a"/></svg>`
}
const text = (t) => ({ type: 'text', text: t })
const message = (id, title, minutes, parts, images = []) => ({
  id, title, images, app: 'Discord', avatar: id, time: Date.now() - minutes * 60000 - 1000,
  body: parts.map((p) => p.text ?? `:${p.name}:`).join(''), parts
})
const party = { type: 'emoji', name: 'party', url: 'party' }
const items = [
  message('maya', 'Maya (#hiking)', 0, [text('Made it to the lake! '), party], [{ url: 'lake', width: 800, height: 480 }]),
  message('sam', 'Sam', 6, [text('Are we still on for game night? I can bring snacks')]),
  message('jo', 'Jo (#general)', 24, [text('@you the build is green again '), party])
]
/** In the order the store shows them. The first one is its card. */
const SHOTS = {
  '01-picture': { popup: items[0] },
  '02-popup': { popup: items[1] },
  '03-list': {},
  '04-fullscreen': { popup: items[0], tap: true }
}

const page = `
import { h, render } from 'preact'
import { Feed } from './shared/feed.ts'
import { App } from './src/App.tsx'
import { Popups } from './overlay/popups.tsx'
import './ui/message.css'
import './overlay/popups.css'
import './src/index.css'

const { shot, items, art } = window.demo
const feed = new Feed((onMessage, onLive) => {
  setTimeout(() => {
    onLive(true)
    onMessage({ type: 'state', state: { items, popup: shot.popup ?? null, queued: 0, problem: null } })
  })
  return (m) => {
    if (m.type === 'picture') setTimeout(() => onMessage({ type: 'picture', url: m.url, data: 'data:image/svg+xml;utf8,' + encodeURIComponent(art[m.url]) }))
  }
})
render(h(App, { feed }), document.getElementById('root'))
if (shot.popup) {
  const popups = document.body.appendChild(document.createElement('div'))
  popups.className = 'popups'
  render(h(Popups, { feed }), popups)
}
if (shot.tap) setTimeout(() => document.querySelector('.popups .popup-image').click(), 600)
`

const temp = mkdtempSync(path.join(os.tmpdir(), 'screenshots-'))
try {
  await build({
    stdin: { contents: page, resolveDir: APP, loader: 'ts' },
    bundle: true, jsx: 'automatic', jsxImportSource: 'preact', outfile: path.join(temp, 'demo.js'), logLevel: 'warning'
  })
  mkdirSync(OUT, { recursive: true })
  for (const [name, shot] of Object.entries(SHOTS)) {
    const html = path.join(temp, `${name}.html`)
    writeFileSync(html, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="demo.css"><body><div id="root"></div>
<script>window.demo = ${JSON.stringify({ shot, items, art: ART }).replaceAll('<', '\\u003c')}</script><script src="demo.js"></script>`)
    const file = path.join(OUT, `${name}.png`)
    rmSync(file, { force: true })
    await promisify(execFile)(CHROME, [
      '--headless=new', `--user-data-dir=${path.join(temp, 'profile')}`, '--no-first-run', '--hide-scrollbars',
      '--force-device-scale-factor=1', '--window-size=800,480', '--virtual-time-budget=3000',
      `--screenshot=${file}`, pathToFileURL(html).href
    ], { timeout: 60000 })
    if (!existsSync(file)) throw new Error(`Chrome made no picture for "${name}"`)
    console.log(file)
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
