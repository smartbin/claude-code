/**
 * Subscribes to a live session's SSE stream and folds the CLI's
 * stream-json events into a renderable conversation model.
 */

import { useEffect, useReducer, useRef } from 'react'
import { openEventStream } from './api.ts'
import type { ChatItem, DesktopSessionStatus, ToolCall } from './types.ts'

export type SessionState = {
  items: ChatItem[]
  status: DesktopSessionStatus
  model: string | null
  sessionId: string | null
  cwd: string | null
  permissionMode: string | null
  /** Text of the assistant message currently streaming via partial deltas. */
  streamingText: string
  lastSeq: number
}

const initialState: SessionState = {
  items: [],
  status: 'starting',
  model: null,
  sessionId: null,
  cwd: null,
  permissionMode: null,
  streamingText: '',
  lastSeq: 0,
}

type Action =
  | { type: 'event'; seq: number; payload: Record<string, unknown> }
  | {
      type: 'permission_resolved'
      requestId: string
      behavior: 'allow' | 'deny'
    }
  | { type: 'reset' }

function textFromContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter(
      (b): b is Record<string, unknown> =>
        !!b &&
        typeof b === 'object' &&
        (b as Record<string, unknown>).type === 'text',
    )
    .map(b => String(b.text ?? ''))
    .join('\n')
}

function toolCallsFromContent(content: unknown): ToolCall[] {
  if (!Array.isArray(content)) return []
  const tools: ToolCall[] = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    const b = block as Record<string, unknown>
    if (b.type === 'tool_use') {
      tools.push({
        toolUseId: String(b.id ?? ''),
        name: String(b.name ?? 'Tool'),
        input: (b.input as Record<string, unknown>) ?? {},
        result: null,
        isError: false,
      })
    }
  }
  return tools
}

function toolInputPreview(input: Record<string, unknown>): string {
  const target =
    input.file_path ??
    input.pattern ??
    input.command ??
    input.url ??
    input.query
  if (typeof target === 'string') return target.slice(0, 120)
  const json = JSON.stringify(input)
  return json.length > 120 ? `${json.slice(0, 120)}…` : json
}

/** Attach a tool_result to the matching tool_use card (latest match wins). */
function attachToolResult(
  items: ChatItem[],
  toolUseId: string,
  result: string,
  isError: boolean,
): ChatItem[] {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]
    if (item && item.kind === 'assistant') {
      const idx = item.tools.findIndex(t => t.toolUseId === toolUseId)
      if (idx >= 0) {
        const tools = [...item.tools]
        const existing = tools[idx] as ToolCall
        tools[idx] = { ...existing, result: result.slice(0, 4000), isError }
        const next = [...items]
        next[i] = { ...item, tools }
        return next
      }
    }
  }
  return items
}

function reduce(state: SessionState, action: Action): SessionState {
  if (action.type === 'reset') return initialState
  if (action.type === 'permission_resolved') {
    return {
      ...state,
      items: state.items.map(item =>
        item.kind === 'permission' && item.requestId === action.requestId
          ? { ...item, resolved: action.behavior }
          : item,
      ),
    }
  }

  const { seq, payload } = action
  if (seq <= state.lastSeq && seq !== 0) return state
  const msg = payload
  let next: SessionState = { ...state, lastSeq: Math.max(state.lastSeq, seq) }
  const key = `e${seq}`

  switch (msg.type) {
    case 'system': {
      if (msg.subtype === 'init') {
        next = {
          ...next,
          sessionId: (msg.session_id as string) ?? next.sessionId,
          model: (msg.model as string) ?? next.model,
          cwd: (msg.cwd as string) ?? next.cwd,
          permissionMode: (msg.permissionMode as string) ?? next.permissionMode,
          status: next.status === 'starting' ? 'ready' : next.status,
        }
      }
      break
    }
    case 'user': {
      const message = msg.message as Record<string, unknown> | undefined
      const content = message?.content
      // Tool results come back as user messages with tool_result blocks.
      if (Array.isArray(content)) {
        let handledToolResult = false
        for (const block of content) {
          if (!block || typeof block !== 'object') continue
          const b = block as Record<string, unknown>
          if (b.type === 'tool_result') {
            handledToolResult = true
            const resultText = textFromContent(b.content) || '(no output)'
            next = {
              ...next,
              items: attachToolResult(
                next.items,
                String(b.tool_use_id ?? ''),
                resultText,
                b.is_error === true,
              ),
            }
          }
        }
        if (handledToolResult) break
      }
      // Skip synthetic / subagent messages
      if (msg.parent_tool_use_id != null || msg.isSynthetic) break
      const text = textFromContent(content)
      if (text.trim()) {
        next = {
          ...next,
          items: [...next.items, { kind: 'user', key, text }],
        }
      }
      break
    }
    case 'stream_event': {
      const event = msg.event as Record<string, unknown> | undefined
      if (msg.parent_tool_use_id != null) break
      if (event?.type === 'content_block_delta') {
        const delta = event.delta as Record<string, unknown> | undefined
        if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
          next = {
            ...next,
            status: 'running',
            streamingText: next.streamingText + delta.text,
          }
        }
      }
      break
    }
    case 'assistant': {
      if (msg.parent_tool_use_id != null) break
      const message = msg.message as Record<string, unknown> | undefined
      const content = message?.content
      const text = textFromContent(content)
      const tools = toolCallsFromContent(content)
      const error = typeof msg.error === 'string' ? msg.error : null
      if (text.trim() || tools.length > 0 || error) {
        next = {
          ...next,
          status: 'running',
          streamingText: '',
          items: [
            ...next.items,
            { kind: 'assistant', key, text, tools, error },
          ],
        }
      } else {
        next = { ...next, streamingText: '' }
      }
      break
    }
    case 'control_request': {
      const request = msg.request as Record<string, unknown> | undefined
      if (request?.subtype === 'can_use_tool') {
        next = {
          ...next,
          items: [
            ...next.items,
            {
              kind: 'permission',
              key,
              requestId: String(msg.request_id ?? ''),
              toolName: String(request.tool_name ?? 'Tool'),
              inputPreview: toolInputPreview(
                (request.input as Record<string, unknown>) ?? {},
              ),
              resolved: null,
            },
          ],
        }
      }
      break
    }
    case 'result': {
      next = {
        ...next,
        status: 'ready',
        streamingText: '',
        items: [
          ...next.items,
          {
            kind: 'result',
            key,
            isError: msg.is_error === true,
            durationMs: Number(msg.duration_ms ?? 0),
            text: typeof msg.result === 'string' ? msg.result : '',
          },
        ],
      }
      break
    }
    case 'desktop': {
      if (msg.subtype === 'status' && typeof msg.status === 'string') {
        next = { ...next, status: msg.status as DesktopSessionStatus }
      } else if (msg.subtype === 'stderr' || msg.subtype === 'spawn_error') {
        const stderr = Array.isArray(msg.lines)
          ? (msg.lines as string[])
          : msg.message
            ? [String(msg.message)]
            : []
        next = {
          ...next,
          status: 'exited',
          items: [
            ...next.items,
            {
              kind: 'exited',
              key,
              exitCode: (msg.exitCode as number | null) ?? null,
              stderr,
            },
          ],
        }
      }
      break
    }
    default:
      break
  }

  return next
}

export function useSession(liveId: string | null) {
  const [state, dispatch] = useReducer(reduce, initialState)
  const lastSeqRef = useRef(0)
  lastSeqRef.current = state.lastSeq

  useEffect(() => {
    dispatch({ type: 'reset' })
    if (!liveId) return
    const close = openEventStream(liveId, 0, (seq, payload) => {
      dispatch({ type: 'event', seq, payload })
    })
    return close
  }, [liveId])

  return {
    state,
    markPermissionResolved(requestId: string, behavior: 'allow' | 'deny') {
      dispatch({ type: 'permission_resolved', requestId, behavior })
    },
  }
}
