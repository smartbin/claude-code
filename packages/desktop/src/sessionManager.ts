/**
 * Desktop session manager.
 *
 * Spawns one Claude Code CLI subprocess per session in headless
 * stream-json mode (`--print --input-format stream-json --output-format
 * stream-json`), parses NDJSON stdout into an event buffer, and fans
 * events out to SSE subscribers. Mirrors the bridge pattern in
 * `src/bridge/sessionRunner.ts` without the remote-server coupling.
 */

import { type ChildProcess, spawn } from 'child_process'
import { randomUUID } from 'crypto'
import { createInterface } from 'readline'
import { loadSessionHistory } from './history.js'
import type {
  CreateSessionRequest,
  DesktopEvent,
  DesktopMetaEvent,
  DesktopSessionStatus,
  LiveSessionSummary,
} from './types.js'

const MAX_EVENTS = 5000
const MAX_STDERR_LINES = 50

export type EventListener = (event: DesktopEvent) => void

export type DesktopSession = {
  liveId: string
  sessionId: string | null
  status: DesktopSessionStatus
  cwd: string
  model: string | null
  permissionMode: string
  title: string | null
  createdAt: number
  events: DesktopEvent[]
  /** Original tool inputs for pending can_use_tool requests, keyed by request_id. */
  pendingPermissions: Map<string, Record<string, unknown>>
  child: ChildProcess
  listeners: Set<EventListener>
  lastStderr: string[]
  nextSeq: number
}

export type SessionManagerOptions = {
  cliCommand: string[]
  defaultCwd: string
  env?: NodeJS.ProcessEnv
  onLog?: (msg: string) => void
}

function firstTextBlock(message: unknown): string | null {
  if (!message || typeof message !== 'object') return null
  const content = (message as Record<string, unknown>).content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return null
  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      (block as Record<string, unknown>).type === 'text'
    ) {
      const text = (block as Record<string, unknown>).text
      if (typeof text === 'string' && text.trim()) return text.trim()
    }
  }
  return null
}

export class SessionManager {
  private sessions = new Map<string, DesktopSession>()

  constructor(private readonly opts: SessionManagerOptions) {}

  private log(msg: string): void {
    this.opts.onLog?.(msg)
  }

  list(): LiveSessionSummary[] {
    return [...this.sessions.values()].map(s => ({
      liveId: s.liveId,
      sessionId: s.sessionId,
      status: s.status,
      cwd: s.cwd,
      model: s.model,
      permissionMode: s.permissionMode,
      title: s.title,
      createdAt: s.createdAt,
      eventCount: s.events.length,
    }))
  }

  get(liveId: string): DesktopSession | undefined {
    return this.sessions.get(liveId)
  }

  create(req: CreateSessionRequest): DesktopSession {
    const liveId = randomUUID()
    const cwd = req.cwd || this.opts.defaultCwd
    const permissionMode = req.permissionMode || 'default'

    const [cmd, ...baseArgs] = this.opts.cliCommand
    if (!cmd) throw new Error('Empty CLI command')
    const args = [
      ...baseArgs,
      '--print',
      '--verbose',
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--replay-user-messages',
      '--include-partial-messages',
      '--permission-prompt-tool',
      'stdio',
      '--permission-mode',
      permissionMode,
      ...(req.resume ? ['--resume', req.resume] : []),
    ]

    this.log(`[desktop:session] spawn liveId=${liveId} cwd=${cwd}`)

    const child = spawn(cmd, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...this.opts.env },
      windowsHide: true,
    })

    const session: DesktopSession = {
      liveId,
      sessionId: req.resume ?? null,
      status: 'starting',
      cwd,
      model: null,
      permissionMode,
      title: null,
      createdAt: Date.now(),
      events: [],
      pendingPermissions: new Map(),
      child,
      listeners: new Set(),
      lastStderr: [],
      nextSeq: 1,
    }
    this.sessions.set(liveId, session)

    if (child.stderr) {
      const rl = createInterface({ input: child.stderr })
      rl.on('line', line => {
        if (session.lastStderr.length >= MAX_STDERR_LINES) {
          session.lastStderr.shift()
        }
        session.lastStderr.push(line)
      })
    }

    if (child.stdout) {
      const rl = createInterface({ input: child.stdout })
      rl.on('line', line => this.handleLine(session, line))
    }

    child.on('close', code => {
      this.log(
        `[desktop:session] exit liveId=${liveId} code=${code} stderr=${session.lastStderr.slice(-3).join(' | ')}`,
      )
      this.setStatus(session, 'exited')
      this.pushMeta(session, {
        type: 'desktop',
        subtype: 'stderr',
        exitCode: code,
        lines: session.lastStderr.slice(-10),
      })
    })

    child.on('error', err => {
      this.log(`[desktop:session] spawn error liveId=${liveId}: ${err.message}`)
      this.setStatus(session, 'exited')
      this.pushMeta(session, {
        type: 'desktop',
        subtype: 'spawn_error',
        message: err.message,
      })
    })

    if (req.resume) {
      // In --resume mode the CLI is silent until the first new message, so
      // seed the event stream with stored history and mark the session ready.
      void this.seedResumedSession(session, req.resume, cwd)
    }

    return session
  }

  private async seedResumedSession(
    session: DesktopSession,
    resumeSessionId: string,
    cwd: string,
  ): Promise<void> {
    try {
      const history = await loadSessionHistory(resumeSessionId, cwd)
      for (const msg of history) {
        if (session.status === 'exited') return
        if (
          !session.title &&
          msg.type === 'user' &&
          msg.parent_tool_use_id == null
        ) {
          const text = firstTextBlock(msg.message)
          if (text) session.title = text.slice(0, 80)
        }
        this.push(session, msg)
      }
    } catch (err) {
      this.log(
        `[desktop:session] history load failed liveId=${session.liveId}: ${String(err)}`,
      )
    }
    if (session.status === 'starting') {
      this.setStatus(session, 'ready')
    }
  }

  private handleLine(session: DesktopSession, line: string): void {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      return
    }
    if (!parsed || typeof parsed !== 'object') return
    const msg = parsed as Record<string, unknown>

    switch (msg.type) {
      case 'system': {
        if (msg.subtype === 'init') {
          session.sessionId = (msg.session_id as string) ?? session.sessionId
          session.model = (msg.model as string) ?? null
          session.permissionMode =
            (msg.permissionMode as string) ?? session.permissionMode
          if (session.status === 'starting') {
            this.setStatus(session, 'ready')
          }
        }
        break
      }
      case 'user': {
        // First replayed human message becomes the session title.
        if (
          !session.title &&
          msg.parent_tool_use_id == null &&
          !msg.isSynthetic
        ) {
          const text = firstTextBlock(msg.message)
          if (text) session.title = text.slice(0, 80)
        }
        break
      }
      case 'assistant': {
        if (session.status === 'ready') this.setStatus(session, 'running')
        break
      }
      case 'result': {
        this.setStatus(session, 'ready')
        break
      }
      case 'control_request': {
        const request = msg.request as Record<string, unknown> | undefined
        if (request?.subtype === 'can_use_tool') {
          session.pendingPermissions.set(
            msg.request_id as string,
            (request.input as Record<string, unknown>) ?? {},
          )
        }
        break
      }
      default:
        break
    }

    this.push(session, msg)
  }

  private setStatus(session: DesktopSession, status: DesktopSessionStatus) {
    if (session.status === status) return
    session.status = status
    this.pushMeta(session, { type: 'desktop', subtype: 'status', status })
  }

  private pushMeta(session: DesktopSession, meta: DesktopMetaEvent): void {
    this.push(session, meta as unknown as Record<string, unknown>)
  }

  private push(
    session: DesktopSession,
    payload: Record<string, unknown>,
  ): void {
    const event: DesktopEvent = { seq: session.nextSeq++, payload }
    session.events.push(event)
    if (session.events.length > MAX_EVENTS) {
      session.events.splice(0, session.events.length - MAX_EVENTS)
    }
    for (const listener of session.listeners) {
      try {
        listener(event)
      } catch {
        // Listener errors must not break the stream for other subscribers.
      }
    }
  }

  subscribe(
    liveId: string,
    listener: EventListener,
    sinceSeq = 0,
  ): (() => void) | null {
    const session = this.sessions.get(liveId)
    if (!session) return null
    for (const event of session.events) {
      if (event.seq > sinceSeq) listener(event)
    }
    session.listeners.add(listener)
    return () => session.listeners.delete(listener)
  }

  sendUserMessage(liveId: string, text: string): boolean {
    const session = this.sessions.get(liveId)
    if (!session || session.status === 'exited') return false
    const message = {
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text }] },
    }
    this.write(session, message)
    if (session.status === 'ready') this.setStatus(session, 'running')
    return true
  }

  respondPermission(
    liveId: string,
    requestId: string,
    behavior: 'allow' | 'deny',
    message?: string,
  ): boolean {
    const session = this.sessions.get(liveId)
    if (!session) return false
    const input = session.pendingPermissions.get(requestId)
    if (input === undefined) return false
    session.pendingPermissions.delete(requestId)
    const response =
      behavior === 'allow'
        ? { behavior: 'allow', updatedInput: input }
        : { behavior: 'deny', message: message || 'User denied this action' }
    this.write(session, {
      type: 'control_response',
      response: { subtype: 'success', request_id: requestId, response },
    })
    return true
  }

  interrupt(liveId: string): boolean {
    const session = this.sessions.get(liveId)
    if (!session || session.status === 'exited') return false
    this.write(session, {
      type: 'control_request',
      request_id: `desktop-${randomUUID()}`,
      request: { subtype: 'interrupt' },
    })
    return true
  }

  stop(liveId: string): boolean {
    const session = this.sessions.get(liveId)
    if (!session) return false
    if (!session.child.killed) {
      if (process.platform === 'win32') {
        session.child.kill()
      } else {
        session.child.kill('SIGTERM')
      }
    }
    return true
  }

  stopAll(): void {
    for (const liveId of this.sessions.keys()) {
      this.stop(liveId)
    }
  }

  private write(session: DesktopSession, payload: unknown): void {
    const { stdin } = session.child
    if (stdin && !stdin.destroyed) {
      stdin.write(JSON.stringify(payload) + '\n')
    }
  }
}
