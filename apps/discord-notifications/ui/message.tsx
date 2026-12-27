import { createContext, type ComponentChildren } from 'preact'
import { useContext, useEffect, useReducer } from 'preact/hooks'
import type { Feed } from '../shared/feed.ts'
import type { Notice, ViewState } from '../shared/types.ts'

const FeedContext = createContext<Feed>(null!)
export const FeedProvider = FeedContext.Provider

/** The latest state. Redraws whenever it changes or a picture arrives. */
export function useFeed(feed: Feed): ViewState | null {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const off = feed.subscribe(() => redraw(undefined as never))
    redraw(undefined as never) // it may have changed before we subscribed
    return off
  }, [feed])
  return feed.state
}

type PictureProps = { url: string; class: string; alt?: string; onOpen?: () => void }

/** The Car Thing has no internet access, so the PC sends the picture itself. */
export function Picture({ url, class: className, alt = '', onOpen }: PictureProps) {
  const data = useContext(FeedContext).picture(url)
  if (data === null) return alt ? <span class="missing">{alt}</span> : null
  // Holds the place until it arrives, so the text doesn't jump.
  if (data === undefined) return <span class={`${className} loading`} />
  const open =
    onOpen &&
    ((e: Event) => {
      e.stopPropagation()
      onOpen()
    })
  return <img class={className} src={data} alt={alt} onClick={open} />
}

export function Body({ notice }: { notice: Notice }) {
  if (!notice.parts) return <>{notice.body}</>
  return (
    <>
      {notice.parts.map((p, i) =>
        p.type === 'text' ? p.text : <Picture key={i} class="emoji" url={p.url} alt={`:${p.name}:`} />
      )}
    </>
  )
}

type LayerProps = { class: string; onClose: () => void; children: ComponentChildren }

const Layer = ({ class: className, onClose, children }: LayerProps) => (
  <div class={`layer ${className}`} role="button" onClick={onClose}>
    {children}
  </div>
)

/** A picture over the whole screen. Tap anywhere to close. */
export const Viewer = ({ url, onClose }: { url: string; onClose: () => void }) => (
  <Layer class="viewer" onClose={onClose}>
    <Picture class="viewer-image" url={url} alt="Image unavailable" />
  </Layer>
)

type FullProps = { notice: Notice; queued?: number; onClose: () => void; onImage: (url: string) => void }

/** One message filling the screen: a new pop-up, or one opened from the list */
export function FullMessage({ notice, queued = 0, onClose, onImage }: FullProps) {
  const images = notice.images ?? []
  return (
    <Layer class={images.length ? 'popup with-image' : 'popup'} onClose={onClose}>
      <span class="popup-head">
        {notice.avatar && <Picture class="avatar" url={notice.avatar} />}
        <span class="popup-title">{notice.title}</span>
        {queued > 0 && <span class="queued">{queued} more</span>}
      </span>
      {notice.body && (
        <span class="popup-body">
          <Body notice={notice} />
        </span>
      )}
      {images.length > 0 && (
        <span class="popup-images">
          {images.slice(0, 2).map((m) => (
            <Picture key={m.url} class="popup-image" url={m.url} alt="Image unavailable" onOpen={() => onImage(m.url)} />
          ))}
          {images.length > 2 && <span class="queued">+{images.length - 2}</span>}
        </span>
      )}
    </Layer>
  )
}
