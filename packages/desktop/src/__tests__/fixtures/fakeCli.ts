/**
 * Fake Claude Code CLI for session manager tests.
 *
 * Speaks just enough of the stream-json protocol:
 *  - prints a system/init line on startup
 *  - echoes user messages back as an assistant message + result
 *  - a user message containing "NEED_PERMISSION" first emits a
 *    can_use_tool control_request and waits for the control_response,
 *    then reports the decision as an assistant message
 */

import { createInterface } from 'readline'

const sessionId = 'fake-session-1234'

function emit(obj: unknown): void {
  process.stdout.write(`${JSON.stringify(obj)}\n`)
}

emit({
  type: 'system',
  subtype: 'init',
  session_id: sessionId,
  model: 'fake-model-1',
  permissionMode: 'default',
  cwd: process.cwd(),
})

let pendingPermission = false

const rl = createInterface({ input: process.stdin })
rl.on('line', line => {
  let msg: Record<string, unknown>
  try {
    msg = JSON.parse(line) as Record<string, unknown>
  } catch {
    return
  }

  if (msg.type === 'user') {
    const message = msg.message as { content?: Array<{ text?: string }> }
    const text = message?.content?.[0]?.text ?? ''
    if (text.includes('NEED_PERMISSION')) {
      pendingPermission = true
      emit({
        type: 'control_request',
        request_id: 'perm-1',
        request: {
          subtype: 'can_use_tool',
          tool_name: 'Bash',
          input: { command: 'echo hello' },
          tool_use_id: 'tool-1',
        },
      })
      return
    }
    emit({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'text', text: `echo: ${text}` }],
      },
      session_id: sessionId,
    })
    emit({
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 5,
      result: `echo: ${text}`,
      session_id: sessionId,
    })
    return
  }

  if (msg.type === 'control_response' && pendingPermission) {
    pendingPermission = false
    const response = msg.response as {
      request_id?: string
      response?: { behavior?: string; updatedInput?: unknown }
    }
    emit({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [
          {
            type: 'text',
            text: `decision: ${response?.response?.behavior} input: ${JSON.stringify(response?.response?.updatedInput ?? null)}`,
          },
        ],
      },
      session_id: sessionId,
    })
    emit({
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 5,
      result: 'done',
      session_id: sessionId,
    })
  }

  if (msg.type === 'control_request') {
    const request = msg.request as { subtype?: string }
    if (request?.subtype === 'interrupt') {
      emit({
        type: 'control_response',
        response: { subtype: 'success', request_id: msg.request_id },
      })
    }
  }
})
