import { dialog, type BrowserWindow } from 'electron'
import type { Client } from 'ssh2'
import { CONNECTION, type ConnectResult } from '@contracts/connection'
import type { SavedServer } from '@contracts/servers'
import { PRIVILEGE } from '@contracts/privilege'
import { TERMINAL } from '@contracts/terminal'
import { USER_TRACKING } from '@contracts/userTracking'
import { UserError } from '../core/errors'
import { sendTo } from '../core/ipc'
import { addressOf, cancelled, connectToServer, describeError } from '../modules/connection'
import type { SessionFiles } from '../modules/files'
import type { ServerStore } from '../modules/servers'
import { openTerminal, type TerminalSession } from '../modules/terminal'
import { UserDetector } from '../modules/userTracking'
import { FileAccess } from './fileAccess'

/** Everything that belongs to one connected server. This is where the modules meet. */
interface Session {
  server: string
  client: Client
  terminal: TerminalSession
  detector: UserDetector
  access: FileAccess
}

/**
 * All open servers, one session for each tab. Sessions share nothing:
 * each has its own connection, terminal, files and user tracking.
 */
export class Sessions {
  private readonly open = new Map<string, Session>()
  private readonly opening = new Map<string, AbortController>()

  constructor(private readonly store: ServerStore) {}

  readonly terminal = (id: string): TerminalSession | undefined => this.open.get(id)?.terminal
  readonly files = (id: string): SessionFiles | undefined => {
    const session = this.open.get(id)
    return (
      session && { files: session.access.files, user: session.access.user, server: session.server }
    )
  }
  readonly unlock = (id: string): void => this.open.get(id)?.access.unlock()

  readonly connect = async (
    window: BrowserWindow,
    id: string,
    serverId: number
  ): Promise<ConnectResult> => {
    if (this.open.has(id) || this.opening.has(id)) throw new Error('This session is already open')
    const attempt = new AbortController()
    this.opening.set(id, attempt)
    try {
      const server = this.store.server(serverId)
      if (!server) throw new UserError('This server is not saved any more.')
      const session = await this.openSession(window, id, server, attempt.signal)
      if (attempt.signal.aborted) {
        session.client.destroy()
        throw cancelled()
      }
      this.open.set(id, session)
      session.detector.start()
      return { ok: true, server }
    } catch (error) {
      return { ok: false, message: describeError(error) }
    } finally {
      if (this.opening.get(id) === attempt) this.opening.delete(id)
    }
  }

  /** Closes the connection, or cancels one that is still opening. */
  readonly disconnect = (id: string): void => {
    this.opening.get(id)?.abort()
    this.opening.delete(id)
    const session = this.open.get(id)
    this.open.delete(id) // first, so its 'close' event is not reported as a lost connection
    session?.detector.stop()
    session?.access.stop()
    session?.client.end()
  }

  disconnectAll(): void {
    for (const id of [...this.opening.keys(), ...this.open.keys()]) this.disconnect(id)
  }

  /** After a server was really reinstalled, the user can trust its new identity. */
  readonly forgetIdentity = async (window: BrowserWindow, serverId: number): Promise<void> => {
    const server = this.store.server(serverId)
    if (!server) return
    const address = addressOf(server.host, server.port)
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      title: 'Forget identity',
      message: `Forget the identity of ${address}?`,
      detail:
        'Do this only if you know why it changed, for example after a reinstall. ' +
        'You will see the new fingerprint and can check it when you connect again.',
      buttons: ['Cancel', 'Forget'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    if (response === 1) this.store.hostKeys.remove(address)
  }

  /** Logs in and starts every module for this server. If one step fails, nothing stays open. */
  private async openSession(
    window: BrowserWindow,
    id: string,
    server: SavedServer,
    signal: AbortSignal
  ): Promise<Session> {
    const client = await connectToServer(window, server, this.store.hostKeys, signal)

    let endedEarly = ''
    const ended = (message: string): void => {
      if (this.open.get(id)?.client === client) {
        this.disconnect(id)
        sendTo(window, CONNECTION.lost, id, message)
      } else {
        endedEarly ||= message // still opening, or we closed it ourselves
      }
    }
    const lost = (): void => ended('The connection to the server was lost.')
    client.on('close', lost)

    // Cancel must also work while the terminal is opening.
    const drop = (): void => void client.destroy()
    signal.addEventListener('abort', drop)
    try {
      const terminal = await openTerminal(client, {
        onData: (data) => sendTo(window, TERMINAL.data, id, data),
        onClose: (exitedNormally) =>
          exitedNormally ? ended('The terminal session ended.') : lost()
      })
      if (endedEarly) throw new UserError(endedEarly)

      const access = new FileAccess({
        client,
        window,
        server: server.name,
        loginUser: server.username,
        onChange: (user) => sendTo(window, PRIVILEGE.changed, id, user)
      })
      return {
        client,
        terminal,
        server: server.name,
        access,
        detector: new UserDetector(client, terminal.id, (user) => {
          sendTo(window, USER_TRACKING.changed, id, user)
          access.follow(user)
        })
      }
    } catch (error) {
      client.destroy()
      throw signal.aborted ? cancelled() : error
    } finally {
      signal.removeEventListener('abort', drop)
    }
  }
}
