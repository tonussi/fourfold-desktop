// Runs the fourfold-parallel Vite app pointed at the bundled bible-api.
// The frontend's .gitignore ignores .env* files, so the values are passed here.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { API_PORT } from './config.mjs'

const script = process.argv[2] === 'build' ? 'build' : 'dev'
const cwd = fileURLToPath(new URL('../fourfold-parallel', import.meta.url))
const env = {
  ...process.env,
  VITE_BIBLE_API_URL: 'http://127.0.0.1',
  VITE_BIBLE_API_PORT: String(API_PORT),
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const { status } = spawnSync(npm, ['run', script], { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' })
process.exit(status ?? 1)
