// Privilege module: files as another user, after `su` or `sudo` in the terminal.
// Passwords are never part of these messages. They use contracts/secrets.ts.

export const PRIVILEGE = {
  unlock: 'privilege:unlock',
  /** Backend -> UI */
  changed: 'privilege:changed'
} as const

/** Which user do the files panel and the editor work as? */
export interface FileUser {
  /** Checked on the server with `id`. This is not only a guess. */
  user: string
  /** The terminal's user, if we have no access as that user (yet). Otherwise null. */
  wanted: string | null
  /** True while we try to get the access. */
  opening: boolean
  /** Why it did not work. */
  problem: string
}

export interface PrivilegeApi {
  /** Tries again to get access as the terminal's user. */
  unlock(sessionId: string): Promise<void>
  /** Returns a function that stops listening. */
  onChange(sessionId: string, listener: (user: FileUser) => void): () => void
}
