// Runs the fourfold-parallel Vite app pointed at the bundled bible-api.
// The frontend's .gitignore ignores .env* files, so the values are passed here.
// In dev, scripts/dev.mjs chooses the ports (FOURFOLD_DEV_PORT, FOURFOLD_API_PORT);
// a build always uses the default API port, which is the one the built app starts.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { API_PORT, DEV_PORT } from './config.mjs'

const script = process.argv[2] === 'build' ? 'build' : 'dev'
const dev = script === 'dev'
const cwd = fileURLToPath(new URL('../fourfold-parallel', import.meta.url))
const env = {
  ...process.env,
  VITE_BIBLE_API_URL: 'http://127.0.0.1',
  VITE_BIBLE_API_PORT: String((dev && process.env.FOURFOLD_API_PORT) || API_PORT),
}

const args = ['run', script]
// strictPort: fail instead of moving to a port the Tauri window is not pointed at.
if (dev) args.push('--', '--port', String(process.env.FOURFOLD_DEV_PORT || DEV_PORT), '--strictPort')

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const { status } = spawnSync(npm, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' })
process.exit(status ?? 1)
