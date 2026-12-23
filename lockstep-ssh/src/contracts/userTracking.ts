// User tracking module: messages between the UI and the backend.

export const USER_TRACKING = {
  /** Backend -> UI */
  changed: 'terminal:user'
} as const

export type SwitchMethod = 'su' | 'sudo'

/** Who the terminal is running as. A hint for the UI, not a proof. */
export interface TerminalUser {
  /** null if we cannot know. Then `problem` says why. */
  user: string | null
  /** How the user switched. null means: still the login user. */
  method: SwitchMethod | null
  problem: string | null
}

export interface UserTrackingApi {
  /** Reports every change of the terminal's user. Returns a function that stops listening. */
  onChange(sessionId: string, listener: (user: TerminalUser) => void): () => void
}
