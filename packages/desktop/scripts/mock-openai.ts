/**
 * Mock OpenAI-compatible endpoint for offline desktop-shell development.
 *
 * Lets the desktop shell drive a full conversation loop (streaming text,
 * a scripted Bash tool call to exercise the permission flow, tool results)
 * without real credentials, via the repo's OpenAI compat layer:
 *
 *   CLAUDE_CODE_USE_OPENAI=1 \
 *   OPENAI_BASE_URL=http://127.0.0.1:5623/v1 \
 *   OPENAI_API_KEY=mock OPENAI_MODEL=mock-gpt \
 *   bun run desktop
 *
 * Start with: bun run packages/desktop/scripts/mock-openai.ts
 */

const port = Number(process.env.MOCK_OPENAI_PORT || '5623')

type ChatMessage = {
  role: string
  content?: unknown
  tool_calls?: unknown[]
}

function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map(part =>
        part && typeof part === 'object' && 'text' in part
          ? String((part as { text: unknown }).text)
          : '',
      )
      .filter(text => !text.includes('<system-reminder>'))
      .join('')
  }
  return ''
}

function sseChunk(delta: Record<string, unknown>, finish: string | null) {
  return {
    id: 'chatcmpl-mock',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: 'mock-gpt',
    choices: [{ index: 0, delta, finish_reason: finish }],
  }
}

function streamResponse(
  pieces: Array<Record<string, unknown>>,
  finish: string,
): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
      send(sseChunk({ role: 'assistant' }, null))
      for (const piece of pieces) {
        await new Promise(resolve => setTimeout(resolve, 120))
        send(sseChunk(piece, null))
      }
      send(sseChunk({}, finish))
      send({
        id: 'chatcmpl-mock',
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: 'mock-gpt',
        choices: [],
        usage: { prompt_tokens: 128, completion_tokens: 64, total_tokens: 192 },
      })
      controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      controller.close()
    },
  })
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream' },
  })
}

function textPieces(text: string): Array<Record<string, unknown>> {
  // Split into word-ish chunks so the UI shows real streaming.
  const words = text.split(/(?<=\s)/)
  const pieces: Array<Record<string, unknown>> = []
  for (let i = 0; i < words.length; i += 3) {
    pieces.push({ content: words.slice(i, i + 3).join('') })
  }
  return pieces
}

function decideReply(messages: ChatMessage[]): Response {
  const hasToolResult = messages.some(m => m.role === 'tool')
  const lastUser = [...messages]
    .reverse()
    .find(m => m.role === 'user' && textOf(m.content).trim())
  const userText = lastUser ? textOf(lastUser.content) : ''

  if (hasToolResult) {
    return streamResponse(
      textPieces(
        'The command ran successfully — I inspected the output above. ' +
          'The workspace looks healthy; let me know what you want to do next.',
      ),
      'stop',
    )
  }

  if (/list files|列出文件/i.test(userText)) {
    return streamResponse(
      [
        {
          tool_calls: [
            {
              index: 0,
              id: 'call_mock_1',
              type: 'function',
              function: { name: 'Bash', arguments: '' },
            },
          ],
        },
        {
          tool_calls: [
            {
              index: 0,
              function: {
                arguments: JSON.stringify({
                  // A write command so the default permission mode asks first.
                  command:
                    'echo "hello from desktop" > /tmp/desktop_demo_output.txt && ls -la /tmp/desktop_demo_output.txt',
                  description: 'Write a demo file and list it',
                }),
              },
            },
          ],
        },
      ],
      'tool_calls',
    )
  }

  return streamResponse(
    textPieces(
      `Hello from the mock model! You said: "${userText.slice(0, 120)}". ` +
        'This desktop shell is talking to a scripted OpenAI-compatible endpoint, ' +
        'so no real tokens are being spent. Ask me to "list files" to see a ' +
        'tool call with a permission prompt.',
    ),
    'stop',
  )
}

Bun.serve({
  port,
  idleTimeout: 0,
  async fetch(req) {
    const url = new URL(req.url)
    if (req.method === 'POST' && url.pathname.endsWith('/chat/completions')) {
      const body = (await req.json().catch(() => ({}))) as {
        messages?: ChatMessage[]
      }
      return decideReply(body.messages ?? [])
    }
    if (req.method === 'GET' && url.pathname.endsWith('/models')) {
      return Response.json({
        object: 'list',
        data: [{ id: 'mock-gpt', object: 'model' }],
      })
    }
    return Response.json({ error: 'not found' }, { status: 404 })
  },
})

console.error(`[mock-openai] listening on http://127.0.0.1:${port}/v1`)
