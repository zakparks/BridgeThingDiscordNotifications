/** The dial press and the back button */
const CLOSE_KEYS = ['Enter', 'Escape']

/**
 * While isOpen() is true, the dial press and the back button call close() and nothing else on the
 * screen sees them. Every other key, and these two the rest of the time, go to the app as normal.
 * With first, it acts before the app does. The overlay needs that, and so must be the only one to use it.
 */
export function closeWithKeys(isOpen: () => boolean, close: () => void, first = false): () => void {
  // From press to release, so holding the button or letting go doesn't reach the app either.
  const ours = new Set<string>()
  const swallow = (e: KeyboardEvent) => {
    e.stopImmediatePropagation()
    e.preventDefault()
  }
  const down = (e: KeyboardEvent) => {
    if (!e.repeat) ours.delete(e.key)
    if (ours.has(e.key)) return swallow(e)
    if (e.repeat || !CLOSE_KEYS.includes(e.key) || !isOpen()) return
    ours.add(e.key)
    swallow(e)
    close()
  }
  const up = (e: KeyboardEvent) => {
    if (ours.delete(e.key)) swallow(e)
  }
  window.addEventListener('keydown', down, first)
  window.addEventListener('keyup', up, first)
  return () => {
    window.removeEventListener('keydown', down, first)
    window.removeEventListener('keyup', up, first)
  }
}
