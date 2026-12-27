import { BridgethingClient } from '@bridgething/client'
import { link } from '../link'
const cfg = (window as any).__bridgethingOverlay
if (cfg && !(window as any).__bridgethingOverlayMounted) {
  (window as any).__bridgethingOverlayMounted = true
  const boot = () => {
    const host = document.createElement('div'); host.id = 'lab-host'
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
    const root = host.attachShadow({ mode: 'closed' }); document.body.appendChild(host)
    let shown = false
    const client = new BridgethingClient({ url: cfg.url })
    client.forward.onJson(() => { host.dataset.forward = 'received' })
    const send = link(client, m => {
      if (m.type !== 'popup') return
      shown = true
      root.innerHTML = `<div id=c style="pointer-events:auto;position:absolute;inset:40px;background:#313338;color:#fff;font:28px sans-serif;border-radius:24px;padding:24px"><b></b><p></p><img style="max-height:200px"></div>`
      root.querySelector('b')!.textContent = m.title; root.querySelector('p')!.textContent = m.body
      const img = root.querySelector('img')!; const t = performance.now()
      img.onload = () => { host.dataset.state = 'shown'; send({ type: 'painted', id: m.id, sent: m.sent, img: img.naturalWidth, decodeMs: performance.now() - t }) }
      img.onerror = () => send({ type: 'imgfail', id: m.id })
      img.src = m.image
      ;(root.querySelector('#c') as HTMLElement).onclick = () => hide('tap')
    }, s => { host.dataset.link = s })
    const hide = (why: string) => { shown = false; root.innerHTML = ''; host.dataset.state = 'hidden'; send({ type: 'dismissed', why }) }
    addEventListener('keydown', e => { if (shown && (e.key === 'Enter' || e.key === 'Escape')) { e.stopImmediatePropagation(); e.preventDefault(); hide('key ' + e.key) } }, true)
  }
  document.body ? boot() : addEventListener('DOMContentLoaded', boot, { once: true })
}
