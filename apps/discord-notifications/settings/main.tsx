import { ConfigForm, closeSettings, type ConfigFormHandle } from '@bridgething/client/form'
import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

function Settings() {
  const form = useRef<ConfigFormHandle>(null)
  const [status, setStatus] = useState('')

  return (
    <main>
      <h1>Discord Notifications</h1>
      <p className="hint">
        Your Discord app's details stay on the PC, in %LOCALAPPDATA%\bridgething-discord-notifications\discord.env
      </p>
      <ConfigForm ref={form} />
      <div className="row">
        <button type="button" onClick={() => closeSettings(form.current).catch((e: unknown) => setStatus(String(e)))}>
          Done
        </button>
      </div>
      <p className="status">{status}</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Settings />)
