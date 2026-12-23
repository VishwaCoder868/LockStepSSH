import type { ClientChannel } from 'ssh2'
import { UserError } from '../../core/errors'

/** The server sends this byte after "ready" and after every answer. Base64 never contains it. */
export const END = '\x1e'
export const READY = `${END}ready${END}`

/**
 * The program that runs on the server as the other user. For each request it reads one line:
 *   <length of the input> <the command, as base64>
 * then the input itself (base64), and it answers with base64(output, exit code, errors) + END.
 *
 * Everything is base64, so no file name or file content can disturb the terminal between us.
 * `raw` is important: a normal terminal cuts lines after 4096 bytes and changes line endings.
 */
export const SERVER_PROGRAM = [
  'stty raw -echo',
  'export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin',
  'umask 022',
  'cd / ',
  'printf "\\036ready\\036"',
  'while IFS=" " read -r n s; do ' +
    'head -c "$n" | { ' +
    'exec 3>&1; ' +
    'e=$( (eval "$(printf %s "$s" | base64 -d)") 2>&1 >&3 ); c=$?; ' + // errors -> $e, output -> 3
    'cat >/dev/null; ' + // input that the command did not read
    'printf "\\n%s\\n%s" "$c" "$(printf %s "$e" | base64 -w0)"; ' +
    '} | base64 -w0; printf "\\036"; done'
].join('; ')

export interface Answer {
  output: Buffer
  exitCode: number
  errors: string
}

/** Splits "<output>\n<exit code>\n<errors as base64>". The output itself may contain anything. */
export function parseAnswer(base64: string): Answer {
  const data = Buffer.from(base64, 'base64')
  const second = data.lastIndexOf('\n')
  const first = second > 0 ? data.lastIndexOf('\n', second - 1) : -1
  const exitCode = data.toString('latin1', first + 1, second)
  if (first === -1 || !/^\d+$/.test(exitCode))
    throw new UserError('The server sent a broken answer.')
  return {
    output: data.subarray(0, first),
    exitCode: Number(exitCode),
    errors: Buffer.from(data.toString('latin1', second + 1), 'base64').toString('utf8')
  }
}

/** Runs commands as one user, one after the other. Only the backend can use it, never the UI. */
export class UserShell {
  private queue: Promise<unknown> = Promise.resolve()
  private waiting: { resolve(answer: string): void; reject(error: Error): void } | null = null
  private received: string[] = []
  private closed = false

  constructor(
    readonly user: string,
    private readonly channel: ClientChannel
  ) {
    channel.on('data', (data: Buffer) => this.receive(data.toString('latin1')))
    channel.on('close', () => {
      this.closed = true
      this.waiting?.reject(this.gone())
      this.waiting = null
    })
  }

  onClose(listener: () => void): void {
    this.channel.on('close', listener)
  }

  run(command: string, input: Buffer = Buffer.alloc(0)): Promise<Answer> {
    const next = this.queue.then(() => this.send(command, input))
    this.queue = next.catch(() => {}) // a failed command must not stop the next one
    return next
  }

  close(): void {
    this.channel.close()
  }

  private async send(command: string, input: Buffer): Promise<Answer> {
    if (this.closed) throw this.gone()
    const body = input.toString('base64')
    const answer = new Promise<string>((resolve, reject) => (this.waiting = { resolve, reject }))
    this.channel.write(`${body.length} ${Buffer.from(command).toString('base64')}\n${body}`)
    return parseAnswer(await answer)
  }

  private receive(text: string): void {
    const end = text.indexOf(END)
    this.received.push(end === -1 ? text : text.slice(0, end))
    if (end === -1) return
    const answer = this.received.join('')
    this.received = []
    this.waiting?.resolve(answer)
    this.waiting = null
  }

  private gone(): UserError {
    return new UserError(`The access as ${this.user} has ended.`)
  }
}
