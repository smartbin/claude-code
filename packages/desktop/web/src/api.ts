import type {
  LiveSessionSummary,
  RecentSession,
  ServerStatus,
} from './types.ts'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}: ${body}`)
  }
  return (await res.json()) as T
}

export function getStatus(): Promise<ServerStatus> {
  return request('/api/status')
}

export function getRecents(): Promise<RecentSession[]> {
  return request('/api/recents?limit=50')
}

export function getLiveSessions(): Promise<LiveSessionSummary[]> {
  return request('/api/live')
}

export async function createSession(opts: {
  cwd?: string
  permissionMode?: string
  resume?: string
}): Promise<string> {
  const { liveId } = await request<{ liveId: string }>('/api/sessions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(opts),
  })
  return liveId
}

export function sendMessage(liveId: string, text: string): Promise<unknown> {
  return request(`/api/sessions/${liveId}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  })
}

export function respondPermission(
  liveId: string,
  requestId: string,
  behavior: 'allow' | 'deny',
): Promise<unknown> {
  return request(`/api/sessions/${liveId}/permission`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requestId, behavior }),
  })
}

export function interruptSession(liveId: string): Promise<unknown> {
  return request(`/api/sessions/${liveId}/interrupt`, { method: 'POST' })
}

export function openEventStream(
  liveId: string,
  since: number,
  onEvent: (seq: number, payload: Record<string, unknown>) => void,
): () => void {
  const source = new EventSource(
    `/api/sessions/${liveId}/events?since=${since}`,
  )
  source.onmessage = ev => {
    try {
      const payload = JSON.parse(ev.data) as Record<string, unknown>
      onEvent(Number(ev.lastEventId || '0'), payload)
    } catch {
      // Ignore malformed frames
    }
  }
  return () => source.close()
}
