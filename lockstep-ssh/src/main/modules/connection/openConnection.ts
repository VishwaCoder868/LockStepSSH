import { Client, type AnyAuthMethod, type ParsedKey } from 'ssh2'
import { UserError } from '../../core/errors'
import { cancelled } from './errors'

const SERVER_TIMEOUT_MS = 15_000
const MAX_PASSWORD_ATTEMPTS = 3

export interface ConnectionOptions {
  host: string
  port: number
  username: string
  /** If there is no key, we log in with a password. */
  privateKey?: ParsedKey
  /** Abort this to cancel. */
  signal: AbortSignal
  checkHostKey(key: Buffer, signal: AbortSignal): Promise<boolean>
  askPassword(problem: string | undefined, signal: AbortSignal): Promise<string | null>
}

/**
 * Opens one SSH connection. The order matters:
 *   1. Reach the server.
 *   2. Check its identity (host key).
 *   3. Only then ask for the password and log in.
 */
export function openConnection(options: ConnectionOptions): Promise<Client> {
  const { host, port, username, privateKey } = options

  return new Promise((resolve, reject) => {
    const client = new Client()
    // Closes our popups if the connection ends while they are open.
    const popups = new AbortController()
    let finished = false
    let timer: NodeJS.Timeout | undefined

    const finish = (error?: unknown): void => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      popups.abort()
      options.signal.removeEventListener('abort', onCancel)
      if (error === undefined) {
        resolve(client)
      } else {
        client.destroy()
        reject(error)
      }
    }
    const onCancel = (): void => finish(cancelled())

    // The timer runs only while we wait for the server, never while we wait for the user.
    const waitForServer = (): void => {
      clearTimeout(timer)
      if (finished) return
      timer = setTimeout(
        () => finish(new UserError('The server did not answer in time.')),
        SERVER_TIMEOUT_MS
      )
    }
    const waitForUser = (): void => clearTimeout(timer)

    const chooseLogin = async (allowed: string[] | null): Promise<AnyAuthMethod> => {
      // The first call: ask the server which login methods it allows.
      if (allowed === null) return { type: 'none', username }

      if (privateKey) {
        if (triedKey) throw new UserError('The server did not accept this key for this user.')
        if (!allowed.includes('publickey')) {
          throw new UserError('This server does not allow login with a key.')
        }
        triedKey = true
        return { type: 'publickey', username, key: privateKey }
      }

      if (!allowed.includes('password')) {
        throw new UserError('This server does not allow login with a password. Use a key.')
      }
      if (passwordAttempts === MAX_PASSWORD_ATTEMPTS) {
        throw new UserError('Login failed: wrong username or password.')
      }
      passwordAttempts++
      const problem = passwordAttempts > 1 ? 'Wrong username or password. Try again.' : undefined
      const password = await options.askPassword(problem, popups.signal)
      if (password === null) throw cancelled()
      return { type: 'password', username, password }
    }
    let triedKey = false
    let passwordAttempts = 0

    client.on('ready', () => finish())
    // After `finish`, these do nothing here. The owner of the connection listens for 'close'.
    client.on('error', (error) => finish(error))
    client.on('close', () => finish(new UserError('The server closed the connection.')))

    if (options.signal.aborted) return onCancel()
    options.signal.addEventListener('abort', onCancel)
    waitForServer()

    client.connect({
      host,
      port,
      username,
      readyTimeout: 0, // we use our own timer
      keepaliveInterval: 15_000, // notice a dead network
      hostVerifier: (key: Buffer, verify: (ok: boolean) => void): void => {
        waitForUser()
        options.checkHostKey(key, popups.signal).then((ok) => {
          if (!ok) return finish(cancelled())
          waitForServer()
          verify(true)
        }, finish)
      },
      authHandler: (allowed, _partial, next) => {
        waitForUser()
        chooseLogin(allowed).then((login) => {
          if (finished) return
          waitForServer()
          next(login)
        }, finish)
      }
    })
  })
}
