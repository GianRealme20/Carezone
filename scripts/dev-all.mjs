/**
 * Starts the API and the web app together with one command:
 *
 *   npm run dev:all
 *
 * Both processes share this terminal. Output lines are prefixed with [api] or
 * [web] so you can tell them apart. Press Ctrl+C once to stop both.
 *
 * Running one without the other is the most common reason the site "does not
 * work": the API alone serves JSON on port 3333, and the web app alone cannot
 * sign anyone in.
 */
import { spawn, exec } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const rootDir = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const frontendDir = path.join(rootDir, 'frontend')
const isWindows = process.platform === 'win32'
const npm = isWindows ? 'npm.cmd' : 'npm'

// Fail early with a helpful message instead of a cryptic module error.
if (!existsSync(path.join(rootDir, 'node_modules'))) {
  console.error('Backend dependencies are not installed yet. Run:\n')
  console.error('  npm install\n')
  console.error('Then run this command again.')
  process.exit(1)
}

if (!existsSync(path.join(rootDir, '.env'))) {
  console.error('Missing .env in the project root.')
  console.error('Copy .env.example to .env and fill in MONGODB_CONNECTION + APP_KEY first.')
  process.exit(1)
}

if (!existsSync(path.join(frontendDir, 'node_modules'))) {
  console.error('The web app dependencies are not installed yet. Run:\n')
  console.error('  npm install --prefix frontend\n')
  console.error('Then run this command again.')
  process.exit(1)
}

function readEnvPort() {
  try {
    const content = readFileSync(path.join(rootDir, '.env'), 'utf8')
    const match = content.match(/^PORT\s*=\s*(\d+)/m)
    if (match) return match[1]
  } catch {
    // Fall back to the default port below.
  }
  return '3333'
}

const API_PORT = process.env.PORT ?? readEnvPort()
const WEB_PORT = '5173'
const API_URL = `http://127.0.0.1:${API_PORT}`
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`

const children = []
let shuttingDown = false

function prefixStream(stream, label, target) {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line.trim()) target.write(`[${label}] ${line}\n`)
    }
  })
}

function start(label, cwd, args, extraEnv = {}) {
  const child = spawn(npm, args, {
    cwd,
    shell: isWindows,
    env: { ...process.env, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  prefixStream(child.stdout, label, process.stdout)
  prefixStream(child.stderr, label, process.stderr)

  child.on('exit', (code) => {
    if (shuttingDown) return
    console.log(`\n[${label}] stopped (exit code ${code}). Shutting the other process down.`)
    shutdown(code ?? 1)
  })

  children.push(child)
  return child
}

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (child.exitCode === null && child.pid) {
      try {
        if (isWindows) {
          spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
        } else {
          child.kill('SIGTERM')
        }
      } catch {
        // Process may already be gone.
      }
    }
  }
  setTimeout(() => process.exit(code), 500)
}

function lanAddresses() {
  const addresses = []
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address)
      }
    }
  }
  return addresses
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

console.log('Starting Carezone (API + web app). Press Ctrl+C to stop both.\n')
console.log(`  Web app : http://localhost:${WEB_PORT}`)
for (const ip of lanAddresses()) {
  console.log(`  Phone   : http://${ip}:${WEB_PORT}`)
}
console.log(`  API     : http://localhost:${API_PORT}`)
console.log('\nOpen the "Web app" or "Phone" address in a browser. The API address')
console.log('only returns JSON, so it is not the page you sign in from.\n')

start('api', rootDir, ['run', 'dev'])
start('web', frontendDir, ['run', 'dev'], { API_PROXY_TARGET: API_URL })

async function waitForUrl(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs
  while (!shuttingDown && Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (response.ok) return true
    } catch {
      // Not listening yet; retry shortly.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return false
}

// Wait until both API and web server are actually listening before opening the
// browser so the login screen never hits ECONNREFUSED on first load.
async function openWhenReady() {
  const [apiReady, webReady] = await Promise.all([
    waitForUrl(`${API_URL}/health`),
    waitForUrl(WEB_URL),
  ])
  if (shuttingDown) return

  console.log('\n======================================================')
  if (apiReady && webReady) {
    console.log('  CAREZONE IS READY! LOGIN PAGE (OPEN IN BROWSER):')
    console.log(`     http://localhost:${WEB_PORT}`)
  } else {
    console.log('  Carezone is still starting or hit an error:')
    console.log(`     API (${API_URL}/health): ${apiReady ? 'ready' : 'NOT responding'}`)
    console.log(`     Web (${WEB_URL}): ${webReady ? 'ready' : 'NOT responding'}`)
  }
  console.log('------------------------------------------------------')
  console.log('  NOTE: Do NOT open port 3333 in your browser.')
  console.log('     Port 3333 only returns raw API data.')
  console.log('======================================================\n')

  if (!apiReady || !webReady) return

  try {
    const openCmd = isWindows
      ? `start http://localhost:${WEB_PORT}`
      : process.platform === 'darwin'
        ? `open http://localhost:${WEB_PORT}`
        : `xdg-open http://localhost:${WEB_PORT}`
    exec(openCmd)
  } catch {
    // If auto-opening browser fails, user can click the printed link
  }
}

void openWhenReady()

