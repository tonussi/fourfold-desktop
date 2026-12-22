// Runs `tauri dev` as a self-contained session, so it can run next to another
// Tauri app (or another checkout of this one):
//  - the Vite dev server and the API each take the first free port from their default;
//  - FOURFOLD_INSTANCE=<name> also gives the session its own app data folder.
// FOURFOLD_DEV_PORT / FOURFOLD_API_PORT force a port. Extra arguments go to `tauri dev`.
import { spawn } from 'node:child_process'
import net from 'node:net'
import { fileURLToPath } from 'node:url'
import { API_PORT, DEV_PORT } from './config.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

function canListen(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)))
  })
}

// Free on every interface: Vite listens on all of them, the API on loopback.
async function isFree(port) {
  return (await canListen(port, '0.0.0.0')) && (await canListen(port, '127.0.0.1')) && (await canListen(port, '::'))
}

async function pickPort(envName, fallback, taken = []) {
  const forced = process.env[envName]
  if (forced) {
    const port = Number(forced)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`${envName}=${forced} is not a port`)
    return port
  }
  for (let port = fallback; port < fallback + 100; port++) {
    if (!taken.includes(port) && (await isFree(port))) return port
  }
  throw new Error(`No free port in ${fallback}-${fallback + 99}`)
}

const devPort = await pickPort('FOURFOLD_DEV_PORT', DEV_PORT)
const apiPort = await pickPort('FOURFOLD_API_PORT', API_PORT, [devPort])

const config = { build: { devUrl: `http://localhost:${devPort}` } }
const instance = process.env.FOURFOLD_INSTANCE
if (instance) {
  if (!/^[A-Za-z0-9-]+$/.test(instance)) throw new Error('FOURFOLD_INSTANCE: letters, digits and "-" only')
  config.identifier = `com.tonussi.fourfold.${instance}`
}

console.log(
  `Fourfold dev session: UI on :${devPort}, API on :${apiPort}` + (instance ? `, data in ${config.identifier}` : ''),
)

const tauri = process.platform === 'win32' ? 'tauri.cmd' : 'tauri'
const child = spawn(
  fileURLToPath(new URL(`../node_modules/.bin/${tauri}`, import.meta.url)),
  ['dev', '--config', JSON.stringify(config), ...process.argv.slice(2)],
  {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    // Read by scripts/frontend.mjs (beforeDevCommand) and by the app (src-tauri/src/lib.rs).
    env: { ...process.env, FOURFOLD_DEV_PORT: String(devPort), FOURFOLD_API_PORT: String(apiPort) },
  },
)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
