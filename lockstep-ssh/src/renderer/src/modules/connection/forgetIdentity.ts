/** Forgets the saved identity (host key) of a server. The backend asks the user first. */
export function forgetIdentity(serverId: number): void {
  void window.lockstep.connection.forgetIdentity(serverId)
}
