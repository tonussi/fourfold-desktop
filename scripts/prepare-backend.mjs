// Stages what the desktop app ships for the backend:
//  - src-tauri/resources/bible-api: the bible-api sources + Bible databases + production node_modules
//  - src-tauri/binaries/node-<target triple>: the Node runtime, run by Tauri as a sidecar
// The Node binary must be the same major version that installs node_modules here,
// because better-sqlite3 is a native module built for that Node ABI.
import { execFileSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const source = path.join(root, 'bible-api')
const stage = path.join(root, 'src-tauri', 'resources', 'bible-api')
const binaries = path.join(root, 'src-tauri', 'binaries')

const SKIP = new Set(['.git', 'node_modules', 'logs', 'coverage', 'desktop-data', 'users.db', '.env'])

fs.rmSync(stage, { recursive: true, force: true })
fs.cpSync(source, stage, {
  recursive: true,
  filter: (src) => {
    const name = path.basename(src)
    return !SKIP.has(name) && !name.endsWith('.test.js') && !name.endsWith('.spec.js')
  },
})
console.log(`Copied bible-api to ${path.relative(root, stage)}`)

execSync('npm ci --omit=dev --no-audit --no-fund', { cwd: stage, stdio: 'inherit' })

// Some packages ship musl (Alpine) prebuilds next to the glibc ones. They are never loaded on
// a glibc desktop, and the AppImage bundler fails when it runs `ldd` on them.
if (process.platform === 'linux') {
  const removeMusl = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.name.includes('musl')) fs.rmSync(full, { recursive: true, force: true })
      else if (entry.isDirectory()) removeMusl(full)
    }
  }
  removeMusl(path.join(stage, 'node_modules'))
}

function targetTriple() {
  try {
    const out = execFileSync('rustc', ['-vV'], { encoding: 'utf8' })
    return out.match(/^host: (.+)$/m)[1].trim()
  } catch {
    const arch = { x64: 'x86_64', arm64: 'aarch64' }[process.arch]
    const os = { linux: 'unknown-linux-gnu', darwin: 'apple-darwin', win32: 'pc-windows-msvc' }[process.platform]
    return `${arch}-${os}`
  }
}

const ext = process.platform === 'win32' ? '.exe' : ''
fs.mkdirSync(binaries, { recursive: true })
const nodeTarget = path.join(binaries, `node-${targetTriple()}${ext}`)
fs.copyFileSync(process.execPath, nodeTarget)
fs.chmodSync(nodeTarget, 0o755)
console.log(`Copied Node ${process.version} to ${path.relative(root, nodeTarget)}`)
