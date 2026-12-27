// Runs the lab test. Needs Docker, the bt-lab image and a built app:
//   docker build -t bt-lab lab && bun run build && bun run lab
// Logs and pictures of the screen end up in captures/lab.
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const lab = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(lab)
const out = path.join(root, 'captures', 'lab')
mkdirSync(out, { recursive: true })
const run = spawnSync(
  'docker',
  [
    'run', '--rm', '--name', 'btlab', '--shm-size=1g',
    '-v', `${lab}:/lab:ro`,
    '-v', `${path.join(root, 'apps', 'discord-notifications', 'dist')}:/dist:ro`,
    '-v', `${out}:/out`,
    'bt-lab', 'bash', '-c', "sed 's/\\r$//' /lab/run.sh > /tmp/run.sh && bash /tmp/run.sh"
  ],
  { stdio: 'inherit' }
)
process.exit(run.status ?? 1)
