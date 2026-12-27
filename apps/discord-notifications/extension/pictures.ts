import { Buffer } from 'node:buffer'

const MAX_BYTES = 4 * 1024 * 1024
const MAX_CACHED = 100
const TIMEOUT_MS = 15000

/**
 * Downloads pictures on the PC, since the Car Thing has no internet access.
 * The caller decides which addresses are allowed.
 */
export class Pictures {
  private cache = new Map<string, Promise<string | null>>()
  private log: (message: string) => void

  constructor(log: (message: string) => void) {
    this.log = log
  }

  /** A data: URL, or null if it couldn't be loaded */
  get(url: string): Promise<string | null> {
    const cached = this.cache.get(url)
    if (cached) return cached
    const loading = this.load(url).catch((e: Error) => {
      this.log(`couldn't load a picture: ${e.message}`)
      this.cache.delete(url) // so it can be tried again
      return null
    })
    this.cache.set(url, loading)
    if (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value!)
    return loading
  }

  private async load(url: string): Promise<string> {
    // A redirect could lead away from the hosts we allow.
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' })
    const type = res.headers.get('content-type') ?? ''
    const problem = !res.ok ? `HTTP ${res.status}` : /^image\/[\w.+-]+/.test(type) ? '' : 'not a picture'
    if (problem || !res.body) {
      await res.body?.cancel()
      throw new Error(problem || 'empty')
    }
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length
      if (size > MAX_BYTES) throw new Error('too large')
      chunks.push(chunk)
    }
    return `data:${type.split(';')[0]};base64,${Buffer.concat(chunks).toString('base64')}`
  }
}
