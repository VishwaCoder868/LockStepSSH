// Connection module: messages between the UI and the backend.
// Passwords are never part of these messages. They use contracts/secrets.ts.
//
// Every open tab has its own session ID. All messages about a server carry it,
// so an action in one tab can never reach the server of another tab.

import type { SavedServer } from './servers'

export const CONNECTION = {
  connect: 'connection:open',
  disconnect: 'connection:close',
  forgetIdentity: 'connection:forget-identity',
  /** Backend -> UI */
  lost: 'connection:lost'
} as const

/** `server` is what we really connected to. The saved entry can change later. */
export type ConnectResult = { ok: true; server: SavedServer } | { ok: false; message: string }

export interface ConnectionApi {
  /** The UI chooses a new random session ID (a UUID). The address comes from the saved server. */
  connect(sessionId: string, serverId: number): Promise<ConnectResult>
  /** Closes the connection, or cancels one that is still opening. */
  disconnect(sessionId: string): Promise<void>
  /** Forgets the server's saved identity (host key). The backend asks the user first. */
  forgetIdentity(serverId: number): Promise<void>
  /** Returns a function that stops listening. */
  onLost(sessionId: string, listener: (message: string) => void): () => void
}
