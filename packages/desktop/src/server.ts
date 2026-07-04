/**
 * Desktop shell HTTP server.
 *
 * REST + SSE API consumed by the web UI (and later the Tauri shell):
 *
 *   GET    /api/status                     environment / auth overview
 *   GET    /api/recents                    recent CLI sessions (transcript store)
 *   GET    /api/live                       live desktop sessions
 *   POST   /api/sessions                   create (or resume) a session
 *   GET    /api/sessions/:id/events        SSE event stream (replay + live)
 *   POST   /api/sessions/:id/messages      send a user message
 *   POST   /api/sessions/:id/permission    resolve a can_use_tool request
 *   POST   /api/sessions/:id/interrupt     interrupt the current turn
 *   DELETE /api/sessions/:id               terminate the session process
 *
 * Static files from web/dist are served for all non-/api routes.
 */

import { existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { listSessionsImpl } from '../../../src/utils/listSessionsImpl.js'
import { repoRoot } from './cliCommand.js'
import type { SessionManager } from './sessionManager.js'
import type {
  CreateSessionRequest,
  PermissionDecisionRequest,
} from './types.js'

const WEB_DIST = join(repoRoot, 'packages/desktop/web/dist')

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function isAuthenticated(): boolean {
  if (process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_CODE_OAUTH_TOKEN) {
    return true
  }
  if (
    process.env.CLAUDE_CODE_USE_OPENAI ||
    process.env.CLAUDE_CODE_USE_GEMINI ||
    process.env.CLAUDE_CODE_USE_GROK
  ) {
    return true
  }
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  return existsSync(join(configDir, '.credentials.json'))
}

export type DesktopServerOptions = {
  port: number
  manager: SessionManager
  cliCommand: string[]
  onLog?: (msg: string) => void
}

export function startDesktopServer(opts: DesktopServerOptions) {
  const { manager } = opts

  const server = Bun.serve({
    port: opts.port,
    idleTimeout: 0,
    async fetch(req) {
      const url = new URL(req.url)
      const { pathname } = url

      if (pathname.startsWith('/api/')) {
        return handleApi(req, url)
      }
      return serveStatic(pathname)
    },
  })

  async function handleApi(req: Request, url: URL): Promise<Response> {
    const { pathname } = url
    const method = req.method

    if (method === 'GET' && pathname === '/api/status') {
      return json({
        authenticated: isAuthenticated(),
        cwd: process.cwd(),
        cliCommand: opts.cliCommand.join(' '),
        platform: process.platform,
      })
    }

    if (method === 'GET' && pathname === '/api/recents') {
      const dir = url.searchParams.get('dir') || undefined
      const limit = Number(url.searchParams.get('limit') || '50')
      const sessions = await listSessionsImpl({ dir, limit })
      return json(sessions)
    }

    if (method === 'GET' && pathname === '/api/live') {
      return json(manager.list())
    }

    if (method === 'POST' && pathname === '/api/sessions') {
      const body = (await req.json().catch(() => ({}))) as CreateSessionRequest
      const session = manager.create(body)
      return json({ liveId: session.liveId }, 201)
    }

    const sessionMatch = pathname.match(
      /^\/api\/sessions\/([a-zA-Z0-9-]+)(\/[a-z]+)?$/,
    )
    if (sessionMatch) {
      const liveId = sessionMatch[1] as string
      const sub = sessionMatch[2] ?? ''

      if (method === 'GET' && sub === '/events') {
        return handleEvents(req, liveId, url)
      }
      if (method === 'POST' && sub === '/messages') {
        const body = (await req.json().catch(() => ({}))) as { text?: string }
        if (!body.text || !body.text.trim()) {
          return json({ error: 'text is required' }, 400)
        }
        const ok = manager.sendUserMessage(liveId, body.text)
        return ok ? json({ ok: true }) : json({ error: 'not found' }, 404)
      }
      if (method === 'POST' && sub === '/permission') {
        const body = (await req
          .json()
          .catch(() => ({}))) as PermissionDecisionRequest
        if (!body.requestId || !body.behavior) {
          return json({ error: 'requestId and behavior are required' }, 400)
        }
        const ok = manager.respondPermission(
          liveId,
          body.requestId,
          body.behavior,
          body.message,
        )
        return ok ? json({ ok: true }) : json({ error: 'not found' }, 404)
      }
      if (method === 'POST' && sub === '/interrupt') {
        const ok = manager.interrupt(liveId)
        return ok ? json({ ok: true }) : json({ error: 'not found' }, 404)
      }
      if (method === 'DELETE' && sub === '') {
        const ok = manager.stop(liveId)
        return ok ? json({ ok: true }) : json({ error: 'not found' }, 404)
      }
    }

    return json({ error: 'not found' }, 404)
  }

  function handleEvents(req: Request, liveId: string, url: URL): Response {
    const since = Number(url.searchParams.get('since') || '0')
    const session = manager.get(liveId)
    if (!session) return json({ error: 'not found' }, 404)

    let unsubscribe: (() => void) | null = null
    const stream = new ReadableStream({
      start(controller) {
        const send = (event: { seq: number; payload: unknown }) => {
          try {
            controller.enqueue(
              `id: ${event.seq}\ndata: ${JSON.stringify(event.payload)}\n\n`,
            )
          } catch {
            unsubscribe?.()
          }
        }
        unsubscribe = manager.subscribe(liveId, send, since)
        req.signal.addEventListener('abort', () => {
          unsubscribe?.()
          try {
            controller.close()
          } catch {
            // already closed
          }
        })
      },
      cancel() {
        unsubscribe?.()
      },
    })

    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      },
    })
  }

  async function serveStatic(pathname: string): Promise<Response> {
    if (!existsSync(WEB_DIST)) {
      return new Response(
        'Web UI not built. Run: cd packages/desktop && bun run build:web\n' +
          'Or use the Vite dev server: bun run dev:web',
        { status: 200, headers: { 'content-type': 'text/plain' } },
      )
    }
    const rel = pathname === '/' ? '/index.html' : pathname
    const file = Bun.file(join(WEB_DIST, rel))
    if (await file.exists()) {
      return new Response(file)
    }
    // SPA fallback
    return new Response(Bun.file(join(WEB_DIST, 'index.html')))
  }

  return server
}
