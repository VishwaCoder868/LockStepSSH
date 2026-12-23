import { randomBytes } from 'crypto'
import type { BrowserWindow } from 'electron'
import type { Client, ClientChannel } from 'ssh2'
import type { SwitchMethod } from '@contracts/userTracking'
import { UserError } from '../../core/errors'
import { quote } from '../../core/quote'
import { askSecret } from '../secrets'
import { READY, SERVER_PROGRAM, UserShell } from './userShell'

const TIMEOUT_MS = 15_000
const MAX_PASSWORD_ATTEMPTS = 3

interface Options {
  client: Client
  window: BrowserWindow
  /** The name of the server, for the password window. */
  server: string
  loginUser: string
  target: string
  method: SwitchMethod
  /** Abort this to cancel. */
  signal: AbortSignal
}

/**
 * Opens a hidden shell as `target`, in the same way the user did it in the terminal.
 * The password goes from its own window to the server. We do not keep it.
 */
export async function openShellAs(options: Options): Promise<UserShell> {
  const { window, server, loginUser, target, method, signal } = options
  if (!/^[\p{L}\p{N}_][\p{L}\p{N}_.@-]{0,63}\$?$/u.test(target)) {
    throw new UserError('This user name is not supported.')
  }

  // Sometimes no password is needed: sudo with NOPASSWD, or `su` as root.
  if (method === 'sudo' || loginUser === 'root') {
    const shell = await attempt(options, null)
    if (shell) return verify(shell)
  }

  for (let count = 1; count <= MAX_PASSWORD_ATTEMPTS; count++) {
    const password = await askSecret(
      window,
      {
        title: `Files as ${target}`,
        target: `on ${server}, with ${method}`,
        label: `Password of ${method === 'su' ? target : loginUser}`,
        problem: count > 1 ? 'Wrong password. Try again.' : undefined
      },
      signal
    )
    if (password === null) throw new UserError('No password was given.')
    const shell = await attempt(options, password)
    if (shell) return verify(shell)
  }
  throw new UserError('Wrong password.')
}

/** Never believe that the switch worked. Ask the server who we are. */
async function verify(shell: UserShell): Promise<UserShell> {
  try {
    const { output } = await shell.run('id -un')
    if (output.toString().trim() === shell.user) return shell
  } catch {
    // the same answer as for a wrong user
  }
  shell.close()
  throw new UserError(`The server did not give access as ${shell.user}.`)
}

/** One try. Returns null if a password is needed, or if this password is wrong. */
async function attempt(options: Options, password: string | null): Promise<UserShell | null> {
  const { client, loginUser, target, method, signal } = options
  // Our own text for the password question, so we recognise it in every language and version.
  const question = method === 'su' ? 'Password:' : `lockstep-${randomBytes(8).toString('hex')}`
  const program = quote(SERVER_PROGRAM)
  const command =
    method === 'su'
      ? `exec env LC_ALL=C su -s /bin/sh -c ${program} ${quote(target)}`
      : `exec env LC_ALL=C sudo ${password === null ? '-n' : `-p ${question}`} -H -u ${quote(target)} /bin/sh -c ${program}`

  const channel = await openChannel(client, command)

  return new Promise((resolve, reject) => {
    let output = '' // never show or log this: a strange server could repeat the password
    let passwordSent = false

    const finish = (result: UserShell | null | Error): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      channel.off('data', onData)
      channel.off('close', onClose)
      if (!(result instanceof UserShell)) channel.close()
      if (result instanceof Error) reject(result)
      else resolve(result)
    }
    const onAbort = (): void => finish(new UserError('Cancelled.'))
    const onClose = (): void =>
      finish(
        /not in the sudoers|not allowed to|may not run|afraid I can't/i.test(output)
          ? new UserError(`${loginUser} is not allowed to use sudo for ${target}.`)
          : /not found|No such file/i.test(output)
            ? new UserError(`${method} does not work on this server.`)
            : null
      )
    const onData = (data: Buffer): void => {
      output += data.toString('utf8')
      if (output.includes(READY)) return finish(new UserShell(target, channel))
      if (!output.includes(question)) return
      if (password === null || passwordSent) return finish(null) // asked again: it was wrong
      passwordSent = true
      output = ''
      channel.write(`${password}\n`)
    }
    const timer = setTimeout(
      () => finish(new UserError(`${method} did not answer in time.`)),
      TIMEOUT_MS
    )

    channel.on('data', onData)
    channel.on('close', onClose)
    signal.addEventListener('abort', onAbort)
    if (signal.aborted) onAbort()
  })
}

/** su and sudo want a terminal, so this channel gets one. It is never on the screen. */
function openChannel(client: Client, command: string): Promise<ClientChannel> {
  return new Promise((resolve, reject) => {
    const failed = (): void => reject(new UserError('The server did not allow another session.'))
    try {
      client.exec(command, { pty: { term: 'dumb' } }, (error, channel) =>
        error ? failed() : resolve(channel)
      )
    } catch {
      failed() // the connection is already closed
    }
  })
}
