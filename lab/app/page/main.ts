import { BridgethingClient } from '@bridgething/client'
document.body.insertAdjacentHTML('beforeend', '<p id=keys>keys:</p>')
addEventListener('keydown', e => { document.getElementById('keys')!.textContent += ' ' + e.key })
