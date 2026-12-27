import { BridgethingClient } from '@bridgething/client'
import { render } from 'preact'
import { Feed } from '../shared/feed.ts'
import { link } from '../shared/link.ts'
import '../ui/message.css'
import { App } from './App.tsx'
import { daemonUrl } from './daemon.ts'
import './index.css'

const client = new BridgethingClient({ url: daemonUrl() })
const feed = new Feed((onMessage, onLive) => link(client, 'page', onMessage, onLive))
render(<App feed={feed} />, document.getElementById('root')!)
