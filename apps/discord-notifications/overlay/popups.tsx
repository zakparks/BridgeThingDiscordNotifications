import { useEffect, useRef, useState } from 'preact/hooks'
import type { Feed } from '../shared/feed.ts'
import { closeWithKeys } from '../ui/keys.ts'
import { FeedProvider, FullMessage, useFeed, Viewer } from '../ui/message.tsx'

/** Discord pop-ups, over whatever app is on the screen */
export function Popups({ feed }: { feed: Feed }) {
  const state = useFeed(feed)
  // Closed here at once, without waiting for the PC, which may be asleep by now.
  const [closed, setClosed] = useState('')
  const popup = state?.popup?.id === closed ? null : state?.popup
  const [image, setImage] = useState<string | null>(null)

  // A new message takes over from an open picture.
  useEffect(() => {
    if (popup) setImage(null)
  }, [popup?.id])

  const openImage = (url: string) => {
    // The PC ends the pop-up now, so nothing closes the picture while it is being looked at.
    feed.hold([url])
    setImage(url)
    if (popup) feed.send({ type: 'engage', id: popup.id })
  }
  const close = () => {
    if (image) {
      feed.hold([])
      setImage(null)
    } else if (popup) {
      setClosed(popup.id)
      feed.send({ type: 'dismiss', id: popup.id })
    }
  }

  const now = useRef({ open: false, close })
  now.current = { open: Boolean(image || popup), close }
  useEffect(() => closeWithKeys(() => now.current.open, () => now.current.close(), true), [])

  return (
    <FeedProvider value={feed}>
      {image ? (
        <Viewer url={image} onClose={close} />
      ) : (
        popup && <FullMessage key={popup.id} notice={popup} queued={state!.queued} onClose={close} onImage={openImage} />
      )}
    </FeedProvider>
  )
}
