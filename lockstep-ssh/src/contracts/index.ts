import type { ConnectionApi } from './connection'
import type { FilesApi } from './files'
import type { PrivilegeApi } from './privilege'
import type { ServersApi } from './servers'
import type { TerminalApi } from './terminal'
import type { UserTrackingApi } from './userTracking'
import type { WindowApi } from './window'

/** Everything the main UI can ask the backend: `window.lockstep`. One part per module. */
export interface LockstepApi {
  servers: ServersApi
  connection: ConnectionApi
  terminal: TerminalApi
  userTracking: UserTrackingApi
  privilege: PrivilegeApi
  files: FilesApi
  window: WindowApi
}
