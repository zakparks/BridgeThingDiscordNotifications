import { settings } from '@bridgething/client/settings'
import { useEffect, useRef, useState } from 'react'
import { SETUP_HEADER, SETUP_URL, type SetupRequest, type SetupState } from '../shared/setup.ts'

const POLL_MS = 1500

async function ask(request?: SetupRequest): Promise<SetupState> {
  const res = await settings.fetch(SETUP_URL, {
    method: request ? 'POST' : 'GET',
    headers: { [SETUP_HEADER]: '1' },
    body: request && JSON.stringify(request),
    timeoutMs: 5000
  })
  const answer = (await res.json()) as SetupState & { error?: string }
  if (!res.ok) throw new Error(answer.error ?? `HTTP ${res.status}`)
  return answer
}

/** Turns Discord's own messages into something to act on. */
function explain(reason: string): string {
  if (/invalid_client/.test(reason)) return 'Discord says the client secret is wrong. Reset it on the OAuth2 page, copy the new one and enter it again.'
  if (/client id/i.test(reason)) return "Discord doesn't know that client ID. Copy it again from the OAuth2 page."
  if (/redirect|invalid_grant|invalid_request/i.test(reason)) return 'Discord refused the redirect. Check that http://localhost is saved on the OAuth2 page, exactly like that.'
  if (/isn't running/.test(reason)) return "The Discord desktop app isn't running on this PC. This connects by itself once it is."
  if (/timed out/.test(reason) && /Signing in/.test(reason)) return "The prompt in Discord wasn't answered in time."
  if (/denied|declined|4009|5000/i.test(reason)) return 'The prompt in Discord was declined.'
  return reason
}

function Steps({ onSave, onCancel }: { onSave: (id: string, secret: string) => Promise<void>; onCancel?: () => void }) {
  const [id, setId] = useState('')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    setError('')
    await onSave(id, secret).catch((e: Error) => setError(e.message))
    setBusy(false)
  }
  return (
    <>
      <p>
        Messages already arrive as text. For pictures, custom emoji and avatars, Discord needs you to make your own
        small Discord app. It's free, takes a few minutes, and needs no bot.
      </p>
      <ol>
        <li>
          Open Discord's developer page, select <b>New Application</b> and give it any name.
          <div className="row">
            <button type="button" className="secondary" onClick={() => void ask({ action: 'portal' }).catch((e: Error) => setError(e.message))}>
              Open developer page
            </button>
          </div>
        </li>
        <li>
          On its <b>OAuth2</b> page, add this redirect and save: <code>http://localhost</code>
        </li>
        <li>
          Copy the <b>Client ID</b> from the same page:
          <input value={id} inputMode="numeric" autoComplete="off" spellcheck={false} aria-label="Client ID" placeholder="Client ID" onInput={(e) => setId(e.currentTarget.value)} />
        </li>
        <li>
          Select <b>Reset Secret</b> and copy the <b>Client Secret</b>:
          <input value={secret} type="password" autoComplete="off" aria-label="Client Secret" placeholder="Client Secret" onInput={(e) => setSecret(e.currentTarget.value)} />
        </li>
      </ol>
      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button type="button" disabled={busy || !id.trim() || !secret.trim()} onClick={() => void save()}>
          Connect
        </button>
        {onCancel && (
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <p className="hint">The secret is saved in a file on this PC. It is never sent to the Car Thing.</p>
    </>
  )
}

export function Setup() {
  const [state, setState] = useState<SetupState | null>(null)
  const [lost, setLost] = useState(false)
  const [editing, setEditing] = useState(false)
  /** Counts requests, so a slow answer can't replace a newer one */
  const latest = useRef(0)

  const send = async (request?: SetupRequest) => {
    const mine = ++latest.current
    const answer = await ask(request)
    if (mine !== latest.current) return
    setState(answer)
    setLost(false)
  }
  useEffect(() => {
    const poll = () => {
      const mine = latest.current + 1
      send().catch(() => mine === latest.current && setLost(true))
    }
    poll()
    const timer = setInterval(poll, POLL_MS)
    return () => clearInterval(timer)
  }, [])

  if (lost || !state) {
    return (
      <section>
        <h2>Discord</h2>
        <p>
          {lost
            ? "Can't reach this app's PC side. Open this page in BridgeThing on the PC, and make sure the app's native extension is turned on."
            : 'Checking…'}
        </p>
      </section>
    )
  }

  const { discord, popups } = state
  const save = async (id: string, secret: string) => {
    await send({ action: 'save', id, secret })
    setEditing(false)
  }
  const retry = <button type="button" onClick={() => void send({ action: 'retry' }).catch(() => setLost(true))}>Try again</button>
  const edit = <button type="button" className="secondary" onClick={() => setEditing(true)}>Change details</button>

  return (
    <>
      {!popups && (
        <section>
          <h2>Pop-ups are off</h2>
          <p>
            On BridgeThing's apps screen, under <b>roles</b>, set <b>system overlay</b> to <b>Discord Notifications</b>.
            Until then, messages are only listed in the app.
          </p>
        </section>
      )}
      <section>
        <h2>{discord.step === 'setup' || editing ? 'Set up pictures, emoji and avatars' : 'Discord'}</h2>
        {discord.step === 'setup' || editing ? (
          <Steps onSave={save} onCancel={editing ? () => setEditing(false) : undefined} />
        ) : discord.step === 'connected' ? (
          <>
            <p className="good">Connected. Messages arrive with pictures, custom emoji and avatars.</p>
            <div className="row">{edit}</div>
          </>
        ) : discord.step === 'approve' ? (
          <p><b>Almost done.</b> Switch to Discord on this PC and approve the prompt.</p>
        ) : discord.step === 'connecting' ? (
          <p>Connecting to Discord…</p>
        ) : (
          <>
            <p className="bad">{explain(discord.reason)}</p>
            <p>Messages still arrive as text meanwhile.</p>
            <div className="row">{retry}{edit}</div>
          </>
        )}
      </section>
    </>
  )
}
