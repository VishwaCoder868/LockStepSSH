import { PRIVILEGE } from '@contracts/privilege'
import { handle } from '../../core/ipc'
import { inSession, noArguments } from '../../core/validation'

/** The UI can only say "try again". The backend knows which user and which method. */
export function registerPrivilegeIpc(unlock: (sessionId: string) => void): void {
  handle(PRIVILEGE.unlock, inSession(noArguments), ({ sessionId }) => unlock(sessionId))
}
