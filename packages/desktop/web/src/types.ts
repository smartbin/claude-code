/** Client-side mirrors of the server API types (packages/desktop/src/types.ts). */

export type DesktopSessionStatus = 'starting' | 'ready' | 'running' | 'exited'

export type LiveSessionSummary = {
  liveId: string
  sessionId: string | null
  status: DesktopSessionStatus
  cwd: string
  model: string | null
  permissionMode: string
  title: string | null
  createdAt: number
  eventCount: number
}

export type RecentSession = {
  sessionId: string
  summary: string
  lastModified: number
  customTitle?: string
  firstPrompt?: string
  gitBranch?: string
  cwd?: string
}

export type ServerStatus = {
  authenticated: boolean
  cwd: string
  cliCommand: string
  platform: string
}

// --- Conversation rendering model ------------------------------------------

export type ToolCall = {
  toolUseId: string
  name: string
  input: Record<string, unknown>
  result: string | null
  isError: boolean
}

export type ChatItem =
  | { kind: 'user'; key: string; text: string }
  | {
      kind: 'assistant'
      key: string
      text: string
      tools: ToolCall[]
      error: string | null
    }
  | {
      kind: 'permission'
      key: string
      requestId: string
      toolName: string
      inputPreview: string
      resolved: 'allow' | 'deny' | null
    }
  | {
      kind: 'result'
      key: string
      isError: boolean
      durationMs: number
      text: string
    }
  | { kind: 'exited'; key: string; exitCode: number | null; stderr: string[] }
