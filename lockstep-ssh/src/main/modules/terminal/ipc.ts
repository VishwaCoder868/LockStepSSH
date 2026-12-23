import { clipboard } from 'electron'
import { TERMINAL, type TerminalSize } from '@contracts/terminal'
import { handle } from '../../core/ipc'
import { blocked, inSession, isWholeNumber, MAX_INPUT_BYTES, text } from '../../core/validation'
import type { TerminalSession } from './terminalSession'

/** `find` returns the terminal of one session, or undefined if it is not connected. */
export function registerTerminalIpc(
  find: (sessionId: string) => TerminalSession | undefined
): void {
  handle(TERMINAL.start, inSession(terminalSize), ({ sessionId, input }) =>
    find(sessionId)?.start(input)
  )
  handle(TERMINAL.write, inSession(terminalInput), ({ sessionId, input }) =>
    find(sessionId)?.write(input)
  )
  handle(TERMINAL.resize, inSession(terminalSize), ({ sessionId, input }) =>
    find(sessionId)?.resize(input)
  )
  handle(TERMINAL.shown, inSession(byteCount), ({ sessionId, input }) =>
    find(sessionId)?.shown(input)
  )
  handle(TERMINAL.copyText, text, (value) => clipboard.writeText(value))
}

function terminalSize(args: unknown[]): TerminalSize {
  const { cols, rows } = (args[0] ?? {}) as Record<string, unknown>
  if (!isWholeNumber(cols, 1, 1000) || !isWholeNumber(rows, 1, 1000)) throw blocked('size')
  return { cols, rows }
}

function terminalInput(args: unknown[]): Uint8Array {
  const [data] = args
  if (!(data instanceof Uint8Array) || data.length > MAX_INPUT_BYTES) throw blocked('input')
  return data
}

function byteCount(args: unknown[]): number {
  const [count] = args
  if (!isWholeNumber(count, 0, Number.MAX_SAFE_INTEGER)) throw blocked('byte count')
  return count
}
