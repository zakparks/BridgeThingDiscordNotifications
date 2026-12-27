// From BridgeThing's overlay (see system.ts), plus a layer for our pop-ups.

export type OverlayRoot = {
  top: HTMLElement
  toasts: HTMLElement
  layer: HTMLElement
}

export function mountRoot(css: string): OverlayRoot & { popups: HTMLElement } {
  const host = document.createElement('bridgething-overlay')
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = css
  // First, so that volume, calls and pairing stay visible on top of a pop-up.
  const popups = el('div', 'popups')
  const top = el('div', 'top')
  const toasts = el('div', 'toasts')
  const layer = el('div', '')
  shadow.append(style, popups, top, toasts, layer)
  document.body.appendChild(host)
  return { popups, top, toasts, layer }
}

export function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
