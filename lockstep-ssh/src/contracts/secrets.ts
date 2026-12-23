// Messages between the small password window and the backend.
// The main UI has no access to these.

export const SECRET_IPC = {
  details: 'secret:details',
  submit: 'secret:submit',
  cancel: 'secret:cancel'
} as const

export interface SecretDetails {
  title: string
  /** Who the password is for, for example "nopass@127.0.0.1:2201". */
  target: string
  label: string
  /** What went wrong last time, for example "Wrong password". */
  problem?: string
}

/** What the password window sees as `window.secretPrompt`. */
export interface SecretApi {
  getDetails(): Promise<SecretDetails>
  submit(secret: string): Promise<void>
  cancel(): Promise<void>
}
