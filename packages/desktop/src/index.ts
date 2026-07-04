/**
 * Claude Code Desktop — Phase 1 session controller server.
 *
 * Usage: bun run packages/desktop/src/index.ts
 *   or from the repo root: bun run desktop
 *
 * Env:
 *   CLAUDE_DESKTOP_PORT  server port (default 5620)
 *   CLAUDE_DESKTOP_CLI   command to spawn the CLI (default: in-repo dev CLI)
 *   CLAUDE_DESKTOP_CWD   default working directory for new sessions
 */

import { resolveCliCommand } from './cliCommand.js'
import { startDesktopServer } from './server.js'
import { SessionManager } from './sessionManager.js'

const port = Number(process.env.CLAUDE_DESKTOP_PORT || '5620')
const cliCommand = resolveCliCommand()
const defaultCwd = process.env.CLAUDE_DESKTOP_CWD || process.cwd()

const log = (msg: string) => console.error(msg)

const manager = new SessionManager({
  cliCommand,
  defaultCwd,
  onLog: log,
})

const server = startDesktopServer({ port, manager, cliCommand, onLog: log })

log(`[desktop] server listening on http://localhost:${server.port}`)
log(`[desktop] cli command: ${cliCommand.join(' ')}`)
log(`[desktop] default cwd: ${defaultCwd}`)

process.on('SIGINT', () => {
  manager.stopAll()
  process.exit(0)
})
process.on('SIGTERM', () => {
  manager.stopAll()
  process.exit(0)
})
