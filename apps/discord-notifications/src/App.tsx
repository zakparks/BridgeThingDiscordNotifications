import { useEffect, useRef, useState } from 'preact/hooks'
import type { Feed } from '../shared/feed.ts'
import { picturesIn, type Notice } from '../shared/types.ts'
import { closeWithKeys } from '../ui/keys.ts'
import { Body, FeedProvider, FullMessage, Picture, useFeed, Viewer } from '../ui/message.tsx'

const SCROLL_STEP = 90
/** Connecting normally takes under a second, so only explain the problem after this long */
const EXPLAIN_AFTER_MS = 4000

function ago(time: number, now: number) {
  const min = Math.floor((now - time) / 60000)
  if (min < 1) return 'now'
  if (min < 60) return `${min}m`
  if (min < 1440) return `${Math.floor(min / 60)}h`
  return `${Math.floor(min / 1440)}d`
}

function Connecting() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), EXPLAIN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div class="empty">
      <p>Connecting…</p>
      {slow && <p class="hint">Open BridgeThing on your PC and connect the Car Thing to it by USB.</p>}
    </div>
  )
}

/** The message list. New messages pop up through the overlay, here as in any other app. */
export function App({ feed }: { feed: Feed }) {
  const state = useFeed(feed)
  const [now, setNow] = useState(Date.now())
  const [opened, setOpened] = useState<Notice | null>(null)
  const [image, setImage] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)

  // The overlay connects a moment after the page, so don't complain straight away.
  const [showTodo, setShowTodo] = useState(false)
  const noOverlay = state?.todo === 'overlay'
  useEffect(() => {
    if (!noOverlay) return setShowTodo(false)
    const timer = setTimeout(() => setShowTodo(true), EXPLAIN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [noOverlay])
  useEffect(() => setNow(Date.now()), [state])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  const open = (notice: Notice) => {
    feed.hold(picturesIn(notice))
    setOpened(notice)
  }
  /** A picture always closes to the list */
  const close = () => {
    feed.hold([])
    setImage(null)
    setOpened(null)
  }

  const isOpen = useRef(false)
  isOpen.current = opened !== null
  useEffect(() => closeWithKeys(() => isOpen.current, close), [])
  useEffect(() => {
    // The dial arrives as sideways scrolling.
    const turn = (e: WheelEvent) => {
      if (e.deltaX && !isOpen.current) list.current?.scrollBy({ top: Math.sign(e.deltaX) * SCROLL_STEP })
    }
    window.addEventListener('wheel', turn, { passive: true })
    return () => window.removeEventListener('wheel', turn)
  }, [])

  const items = state?.items ?? []
  return (
    <FeedProvider value={feed}>
      <div class="screen">
        {state?.problem && <div class="problem">{state.problem}</div>}
        {!state?.problem && showTodo && (
          <div class="problem">
            Pop-ups are off. In BridgeThing on your PC, go to apps &gt; roles and set the system overlay to Discord
            Notifications.
          </div>
        )}
        {!state ? (
          <Connecting />
        ) : items.length === 0 ? (
          <div class="empty">
            <p>No new messages</p>
            <button class="action" onClick={() => feed.send({ type: 'test' })}>Send a test</button>
            {state.todo === 'discord' && (
              <p class="hint">For pictures, emoji and avatars, open this app's settings in BridgeThing on your PC.</p>
            )}
          </div>
        ) : (
          <>
            <div class="bar">
              <span>Messages</span>
              <button class="action" onClick={() => feed.send({ type: 'clear' })}>Clear</button>
            </div>
            <div class="list" ref={list}>
              {items.map((n) => (
                <div class="row" role="button" key={n.id} onClick={() => open(n)}>
                  {n.avatar && <Picture class="avatar" url={n.avatar} />}
                  <div class="row-text">
                    <div class="row-head">
                      <span class="row-title">{n.title}</span>
                      <span class="row-time">{ago(n.time, now)}</span>
                    </div>
                    <div class="row-body">{n.body || !n.images?.length ? <Body notice={n} /> : 'Sent an image'}</div>
                  </div>
                  {n.images?.[0] && <Picture class="thumb" url={n.images[0].url} />}
                </div>
              ))}
            </div>
          </>
        )}
        {image ? (
          <Viewer url={image} onClose={close} />
        ) : (
          opened && <FullMessage key={opened.id} notice={opened} onClose={close} onImage={setImage} />
        )}
      </div>
    </FeedProvider>
  )
}
