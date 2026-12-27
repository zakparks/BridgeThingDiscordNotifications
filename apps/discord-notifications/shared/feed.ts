import { picturesIn, type ToDevice, type ToPc, type ViewState } from './types.ts'

type Connect = (onMessage: (m: ToDevice) => void, onLive: (live: boolean) => void) => (m: ToPc) => void

/** What a screen on the Car Thing knows: the latest state from the PC, and the pictures it asked for. */
export class Feed {
  /** Null while there is no connection to the PC */
  state: ViewState | null = null
  readonly send: (m: ToPc) => void
  /** Pictures that arrived, null for ones that failed, undefined for ones on their way */
  private pictures = new Map<string, string | null | undefined>()
  private listeners = new Set<() => void>()
  /** A message the user has open. Its pictures are kept even after it leaves the state. */
  private held: string[] = []

  constructor(connect: Connect) {
    this.send = connect(
      (m) => {
        if (m.type === 'state') {
          this.state = m.state
          this.forgetOldPictures()
        } else if (this.pictures.has(m.url)) this.pictures.set(m.url, m.data)
        this.changed()
      },
      (live) => {
        if (live) return // the state follows
        this.state = null
        // Answers still on their way are lost, and failed ones deserve another try.
        for (const [url, data] of this.pictures) if (!data) this.pictures.delete(url)
        this.changed()
      }
    )
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  picture(url: string): string | null | undefined {
    if (!this.pictures.has(url) && this.state) {
      this.pictures.set(url, undefined)
      this.send({ type: 'picture', url })
    }
    return this.pictures.get(url)
  }

  hold(urls: string[]) {
    this.held = urls
  }

  private forgetOldPictures() {
    const { popup, items = [] } = this.state!
    const wanted = new Set([...this.held, ...[...items, ...(popup ? [popup] : [])].flatMap(picturesIn)])
    for (const url of this.pictures.keys()) if (!wanted.has(url)) this.pictures.delete(url)
  }

  private changed() {
    for (const listener of this.listeners) listener()
  }
}
