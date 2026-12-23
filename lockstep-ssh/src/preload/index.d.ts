import type { LockstepApi } from '@contracts/index'
import type { SecretApi } from '@contracts/secrets'

declare global {
  interface Window {
    /** Only in the main window. */
    lockstep: LockstepApi
    /** Only in the password window. */
    secretPrompt: SecretApi
  }
}
