import type { Notice, ViewState } from '../shared/types.ts'
import type { Settings } from './settings.ts'

const MAX_ITEMS = 50
const MAX_QUEUE = 5

type Shown = Pick<Settings, 'popups' | 'popupSeconds' | 'hideText'>

/** The message list, and the queue of pop-ups shown one at a time. */
export class Inbox {
  private items: Notice[] = []
  private queue: Notice[] = []
  private popup: Notice | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private problem: string | null = null
  private settings: Shown
  private onChange: () => void

  constructor(settings: Shown, onChange: () => void) {
    this.settings = settings
    this.onChange = onChange
  }

  /** What the device may see. Hidden text is removed here, so it never leaves the PC. */
  state(): ViewState & { items: Notice[] } {
    const mask = (n: Notice): Notice =>
      this.settings.hideText ? { ...n, body: 'New message', parts: undefined, images: undefined } : n
    return {
      popup: this.popup && mask(this.popup),
      queued: this.queue.length,
      problem: this.problem,
      items: this.items.map(mask)
    }
  }

  setSettings(settings: Shown) {
    this.settings = settings
    this.onChange()
  }

  setProblem(problem: string | null) {
    if (problem === this.problem) return
    this.problem = problem
    this.onChange()
  }

  add(notice: Notice, silent = false) {
    if (this.items.some((i) => i.id === notice.id)) return
    this.items = [notice, ...this.items].sort((a, b) => b.time - a.time).slice(0, MAX_ITEMS)
    if (!silent && this.settings.popups) {
      // In a burst keep the newest; the rest are still in the list.
      this.queue = [...this.queue, notice].slice(-MAX_QUEUE)
      if (!this.popup) return this.showNext()
    }
    this.onChange()
  }

  dismiss(id: string) {
    if (this.popup?.id === id) this.showNext()
  }

  /** The user is reading it: no timeout, and nothing else pops up from this burst. */
  engage(id: string) {
    if (this.popup?.id !== id) return
    this.queue = []
    this.showNext()
  }

  clear() {
    this.items = []
    this.onChange()
  }

  stop() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private showNext() {
    this.stop()
    this.popup = this.queue.shift() ?? null
    if (this.popup) this.timer = setTimeout(() => this.showNext(), this.settings.popupSeconds * 1000)
    this.onChange()
  }
}
