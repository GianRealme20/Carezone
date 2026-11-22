/**
 * Stops whatever is still holding the dev ports (API 3333, web 5173).
 *
 *   npm run dev:stop
 *
 * Use this when you closed VS Code (or its terminal) without pressing Ctrl+C,
 * and the next `npm run dev:all` complains that a port is already in use or
 * the API cannot reach MongoDB.
 */
import { execFileSync } from 'node:child_process'

const PORTS = [3333, 5173]
const isWindows = process.platform === 'win32'

function pidsOnPortWindows(port) {
  try {
    const output = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess`,
      ],
      { encoding: 'utf8' }
    )
    return [...new Set(output.split(/\r?\n/).map((v) => v.trim()).filter((v) => /^\d+$/.test(v)))]
  } catch {
    return []
  }
}

function pidsOnPortUnix(port) {
  try {
    const output = execFileSync('lsof', ['-ti', `tcp:${port}`], { encoding: 'utf8' })
    return [...new Set(output.split(/\r?\n/).map((v) => v.trim()).filter(Boolean))]
  } catch {
    return []
  }
}

let stopped = 0

for (const port of PORTS) {
  const pids = isWindows ? pidsOnPortWindows(port) : pidsOnPortUnix(port)

  if (pids.length === 0) {
    console.log(`port ${port}: nothing running`)
    continue
  }

  for (const pid of pids) {
    try {
      if (isWindows) {
        execFileSync('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' })
      } else {
        process.kill(Number(pid), 'SIGTERM')
      }
      console.log(`port ${port}: stopped process ${pid}`)
      stopped++
    } catch {
      console.log(`port ${port}: could not stop process ${pid} (maybe already gone)`)
    }
  }
}

console.log(stopped > 0 ? '\nDone. Start again with: npm run dev:all' : '\nAll clean. Start with: npm run dev:all')
