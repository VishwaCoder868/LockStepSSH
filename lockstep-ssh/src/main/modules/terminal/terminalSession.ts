import { randomUUID } from 'crypto'
import type { Client, ClientChannel } from 'ssh2'
import type { TerminalSize } from '@contracts/terminal'
import { UserError } from '../../core/errors'

// The server can send faster than the screen can draw (try the command `yes`).
// So we count bytes that are sent to the UI but not drawn yet, and pause the server.
const PAUSE_ABOVE_BYTES = 512 * 1024
const RESUME_BELOW_BYTES = 128 * 1024

interface TerminalEvents {
  onData(data: Buffer): void
  /** `exitedNormally` is false if the connection broke. */
  onClose(exitedNormally: boolean): void
}

/** The user's shell on the server. */
export class TerminalSession {
  private started = false
  private waitingBytes = 0

  constructor(
    /** The shell carries this ID in LC_LOCKSTEP_ID. The detector uses it to find the shell. */
    readonly id: string,
    private readonly channel: ClientChannel,
    private readonly events: TerminalEvents
  ) {
    let exited = false
    channel.on('exit', () => (exited = true))
    channel.on('close', () => events.onClose(exited))
  }

  /** Until this is called, `ssh2` keeps the first output for us, so nothing is lost. */
  start(size: TerminalSize): void {
    this.resize(size)
    if (this.started) return
    this.started = true
    this.channel.on('data', (data: Buffer) => {
      this.waitingBytes += data.length
      if (this.waitingBytes > PAUSE_ABOVE_BYTES) this.channel.pause()
      this.events.onData(data)
    })
  }

  /** Sends typed keys. Never log or store them: they can contain passwords. */
  write(data: Uint8Array): void {
    if (this.channel.writable) this.channel.write(data)
  }

  resize({ cols, rows }: TerminalSize): void {
    if (this.channel.writable) this.channel.setWindow(rows, cols, 0, 0)
  }

  /** The UI has drawn this many bytes. */
  shown(byteCount: number): void {
    this.waitingBytes = Math.max(0, this.waitingBytes - byteCount)
    if (this.waitingBytes < RESUME_BELOW_BYTES && this.channel.isPaused()) this.channel.resume()
  }
}

export async function openTerminal(
  client: Client,
  events: TerminalEvents
): Promise<TerminalSession> {
  const id = randomUUID()
  let channel: ClientChannel
  try {
    channel = await openShell(client, { LC_LOCKSTEP_ID: id })
  } catch {
    // Some servers refuse our label. Open the shell without it.
    // The detector then finds the shell in another way.
    channel = await openShell(client, {})
  }
  return new TerminalSession(id, channel, events)
}

function openShell(client: Client, env: NodeJS.ProcessEnv): Promise<ClientChannel> {
  return new Promise((resolve, reject) => {
    const failed = (): void =>
      reject(new UserError('Logged in, but the server did not open a terminal.'))
    // The real size comes with start().
    const window = { term: 'xterm-256color', cols: 80, rows: 24 }
    const options = Object.keys(env).length > 0 ? { env } : {}
    try {
      client.shell(window, options, (error, channel) => (error ? failed() : resolve(channel)))
    } catch {
      failed() // the connection is already closed
    }
  })
}
