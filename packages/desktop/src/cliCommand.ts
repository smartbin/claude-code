/**
 * Resolves the command used to spawn a Claude Code CLI session process.
 *
 * Resolution order:
 *   1. `CLAUDE_DESKTOP_CLI` env var — space-separated command, e.g. "claude"
 *      or "node /path/to/dist/cli.js". Used for packaged installs.
 *   2. In-repo dev mode — runs `src/entrypoints/cli.tsx` with Bun, injecting
 *      the same MACRO defines and feature flags as `scripts/dev.ts`.
 */

import { existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import {
  DEFAULT_BUILD_FEATURES,
  getMacroDefines,
} from '../../../scripts/defines.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** Repo root (packages/desktop/src -> repo). */
export const repoRoot = join(__dirname, '..', '..', '..')

export function resolveCliCommand(): string[] {
  const override = process.env.CLAUDE_DESKTOP_CLI
  if (override && override.trim().length > 0) {
    return override.trim().split(/\s+/)
  }

  const cliEntry = join(repoRoot, 'src/entrypoints/cli.tsx')
  if (existsSync(cliEntry)) {
    const defines = {
      ...getMacroDefines(),
      'process.env.NODE_ENV': JSON.stringify('production'),
    }
    const defineArgs = Object.entries(defines).flatMap(([k, v]) => [
      '-d',
      `${k}:${v}`,
    ])
    const featureArgs = DEFAULT_BUILD_FEATURES.flatMap(name => [
      '--feature',
      name,
    ])
    return ['bun', 'run', ...defineArgs, ...featureArgs, cliEntry]
  }

  return ['claude']
}
