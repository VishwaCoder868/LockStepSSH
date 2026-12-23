import type { BrowserWindow } from 'electron'
import { CONNECTION, type ConnectResult } from '@contracts/connection'
import { handle } from '../../core/ipc'
import { inSession, noArguments, savedId } from '../../core/validation'

interface ConnectionActions {
  connect(window: BrowserWindow, sessionId: string, serverId: number): Promise<ConnectResult>
  disconnect(sessionId: string): void
  forgetIdentity(window: BrowserWindow, serverId: number): Promise<void>
}

// The UI sends only the ID of a saved server, never an address.
export function registerConnectionIpc(actions: ConnectionActions): void {
  handle(CONNECTION.connect, inSession(savedId), ({ sessionId, input }, window) =>
    actions.connect(window, sessionId, input)
  )
  handle(CONNECTION.disconnect, inSession(noArguments), ({ sessionId }) =>
    actions.disconnect(sessionId)
  )
  handle(CONNECTION.forgetIdentity, savedId, (id, window) => actions.forgetIdentity(window, id))
}
