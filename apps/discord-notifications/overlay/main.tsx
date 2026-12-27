import { BridgethingClient } from '@bridgething/client'
import { render } from 'preact'
import { Feed } from '../shared/feed.ts'
import { link } from '../shared/link.ts'
import messageCss from '../ui/message.css?inline'
import { mountRoot } from './dom.ts'
import popupsCss from './popups.css?inline'
import { Popups } from './popups.tsx'
import { Overlay } from './system.ts'
import systemCss from './system.css?inline'

// BridgeThing puts this file into every app's page. Only one overlay can be active, so besides
// Discord pop-ups it also has to show volume, calls, pairing, connection and voice (system.ts).

function mount() {
  const cfg = window.__bridgethingOverlay!
  const client = new BridgethingClient({ url: cfg.url })
  const { popups, ...root } = mountRoot(systemCss + messageCss + popupsCss)

  const feed = new Feed((onMessage, onLive) => link(client, 'overlay', onMessage, onLive))
  render(<Popups feed={feed} />, popups)
  // The app underneath must not react to taps on a pop-up.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend']) {
    popups.addEventListener(type, (e) => e.stopPropagation())
  }
  new Overlay(cfg, root, client)
}

if (window.__bridgethingOverlay && !window.__bridgethingOverlayMounted) {
  window.__bridgethingOverlayMounted = true
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })
}
