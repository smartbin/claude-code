/**
 * Shared types for the desktop session controller server.
 *
 * The desktop shell treats the Claude Code CLI as the agent runtime and
 * itself as a session controller (see docs/desktop/desktop plan.md §5).
 * Events flowing to the web UI are the CLI's own stream-json NDJSON
 * messages wrapped in an envelope with a monotonic sequence number.
 */

export type DesktopSessionStatus =
  | 'starting' // process spawned, waiting for system/init
  | 'ready' // init received, idle
  | 'running' // a turn is in flight
  | 'exited' // process ended

/** Envelope for every event delivered to SSE clients. */
export type DesktopEvent = {
  seq: number
  /** Raw parsed NDJSON message from the CLI, or a desktop meta event. */
  payload: Record<string, unknown>
}

/** Desktop-generated meta events use type: 'desktop' to avoid clashing
 * with CLI message types (system/assistant/user/result/control_request). */
export type DesktopMetaEvent = {
  type: 'desktop'
  subtype: 'status' | 'stderr' | 'spawn_error'
  status?: DesktopSessionStatus
  exitCode?: number | null
  lines?: string[]
  message?: string
}

export type LiveSessionSummary = {
  liveId: string
  /** CLI-assigned session id (from system/init); null until init arrives. */
  sessionId: string | null
  status: DesktopSessionStatus
  cwd: string
  model: string | null
  permissionMode: string
  title: string | null
  createdAt: number
  eventCount: number
}

export type CreateSessionRequest = {
  cwd?: string
  permissionMode?: string
  /** Resume an existing CLI session by id (spawns with --resume). */
  resume?: string
}

export type PermissionDecisionRequest = {
  requestId: string
  behavior: 'allow' | 'deny'
  message?: string
}
