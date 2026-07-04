import { afterEach, describe, expect, test } from 'bun:test'
import { join } from 'path'
import type { DesktopEvent } from '../types.js'
import { SessionManager } from '../sessionManager.js'

const fakeCliPath = join(import.meta.dir, 'fixtures/fakeCli.ts')

function createManager(): SessionManager {
  return new SessionManager({
    cliCommand: ['bun', fakeCliPath],
    defaultCwd: process.cwd(),
  })
}

/** Wait until the session's event buffer satisfies a predicate. */
async function waitFor<T>(
  fn: () => T | undefined | false,
  timeoutMs = 5000,
): Promise<T> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const value = fn()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error('waitFor timed out')
}

function payloads(events: DesktopEvent[]): Record<string, unknown>[] {
  return events.map(e => e.payload)
}

let manager: SessionManager | null = null

afterEach(() => {
  manager?.stopAll()
  manager = null
})

describe('SessionManager', () => {
  test('spawns a session and reaches ready on system/init', async () => {
    manager = createManager()
    const session = manager.create({})
    expect(session.status).toBe('starting')

    await waitFor(() => session.status === 'ready')
    expect(session.sessionId).toBe('fake-session-1234')
    expect(session.model).toBe('fake-model-1')

    const types = payloads(session.events).map(p => p.type)
    expect(types).toContain('system')
  })

  test('sendUserMessage round-trips through the CLI and returns to ready', async () => {
    manager = createManager()
    const session = manager.create({})
    await waitFor(() => session.status === 'ready')

    expect(manager.sendUserMessage(session.liveId, 'hello world')).toBe(true)
    expect(session.status).toBe('running')

    await waitFor(() =>
      payloads(session.events).some(
        p =>
          p.type === 'assistant' &&
          JSON.stringify(p).includes('echo: hello world'),
      ),
    )
    await waitFor(() => session.status === 'ready')
  })

  test('permission flow: control_request is tracked and allow sends updatedInput', async () => {
    manager = createManager()
    const session = manager.create({})
    await waitFor(() => session.status === 'ready')

    manager.sendUserMessage(session.liveId, 'NEED_PERMISSION please')
    await waitFor(() => session.pendingPermissions.has('perm-1'))

    expect(manager.respondPermission(session.liveId, 'perm-1', 'allow')).toBe(
      true,
    )
    expect(session.pendingPermissions.has('perm-1')).toBe(false)

    // Fake CLI echoes back the decision it received.
    const decision = await waitFor(() =>
      payloads(session.events).find(
        p => p.type === 'assistant' && JSON.stringify(p).includes('decision:'),
      ),
    )
    const text = JSON.stringify(decision)
    expect(text).toContain('decision: allow')
    expect(text).toContain('echo hello')
  })

  test('respondPermission returns false for unknown request ids', async () => {
    manager = createManager()
    const session = manager.create({})
    await waitFor(() => session.status === 'ready')
    expect(manager.respondPermission(session.liveId, 'nope', 'deny')).toBe(
      false,
    )
  })

  test('subscribe replays buffered events and receives live ones', async () => {
    manager = createManager()
    const session = manager.create({})
    await waitFor(() => session.status === 'ready')

    const received: DesktopEvent[] = []
    const unsubscribe = manager.subscribe(session.liveId, e => received.push(e))
    expect(unsubscribe).not.toBeNull()

    // Replay includes the init event
    expect(received.some(e => e.payload.type === 'system')).toBe(true)

    manager.sendUserMessage(session.liveId, 'live event')
    await waitFor(() =>
      received.some(
        e =>
          e.payload.type === 'assistant' &&
          JSON.stringify(e.payload).includes('live event'),
      ),
    )

    // Sequence numbers are strictly increasing
    for (let i = 1; i < received.length; i++) {
      const prev = received[i - 1] as DesktopEvent
      const curr = received[i] as DesktopEvent
      expect(curr.seq).toBeGreaterThan(prev.seq)
    }
    unsubscribe?.()
  })

  test('stop terminates the process and marks session exited', async () => {
    manager = createManager()
    const session = manager.create({})
    await waitFor(() => session.status === 'ready')

    expect(manager.stop(session.liveId)).toBe(true)
    await waitFor(() => session.status === 'exited')
    expect(manager.sendUserMessage(session.liveId, 'too late')).toBe(false)
  })
})
