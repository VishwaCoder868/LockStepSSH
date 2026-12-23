// Terminal module: messages between the UI and the backend.

export const TERMINAL = {
  start: 'terminal:start',
  write: 'terminal:write',
  resize: 'terminal:resize',
  shown: 'terminal:shown',
  copyText: 'clipboard:write',
  /** Backend -> UI */
  data: 'terminal:data'
} as const

export interface TerminalSize {
  cols: number
  rows: number
}

export interface TerminalApi {
  /** Tells the backend that the terminal is on screen and ready for data. */
  start(sessionId: string, size: TerminalSize): Promise<void>
  /** Sends what the user typed. */
  write(sessionId: string, data: Uint8Array): Promise<void>
  resize(sessionId: string, size: TerminalSize): Promise<void>
  /** Reports how many bytes are now drawn, so the backend can send more. */
  shown(sessionId: string, byteCount: number): Promise<void>
  copyText(text: string): Promise<void>
  /** Returns a function that stops listening. */
  onData(sessionId: string, listener: (data: Uint8Array) => void): () => void
}
