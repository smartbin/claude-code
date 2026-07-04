/**
 * Loads prior conversation history for a resumed session by reading the
 * CLI's transcript JSONL directly (portable path — no CLI bootstrap).
 *
 * In `--resume` + stream-json mode the CLI stays silent until the first
 * new user message, so the desktop server seeds the event stream with
 * the stored user/assistant messages to render history immediately.
 */

import { readFile } from 'fs/promises'
import { resolveSessionFilePath } from '../../../src/utils/sessionStoragePortable.js'

const MAX_HISTORY_MESSAGES = 200
const MAX_TRANSCRIPT_BYTES = 20 * 1024 * 1024

export async function loadSessionHistory(
  sessionId: string,
  cwd?: string,
): Promise<Record<string, unknown>[]> {
  const resolved = await resolveSessionFilePath(sessionId, cwd)
  if (!resolved || resolved.fileSize > MAX_TRANSCRIPT_BYTES) return []

  let text: string
  try {
    text = await readFile(resolved.filePath, 'utf8')
  } catch {
    return []
  }

  const messages: Record<string, unknown>[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      continue
    }
    if (!parsed || typeof parsed !== 'object') continue
    const msg = parsed as Record<string, unknown>
    if (
      (msg.type === 'user' || msg.type === 'assistant') &&
      !msg.isSidechain &&
      msg.message
    ) {
      messages.push({ ...msg, isReplay: true })
    }
  }
  return messages.slice(-MAX_HISTORY_MESSAGES)
}
