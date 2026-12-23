import { dialog, type BrowserWindow } from 'electron'
import { createHash } from 'crypto'
import { UserError } from '../../core/errors'

// The host key is the server's identity card. If it changes, someone may be
// pretending to be the server, so we must not send a password to it.
// Trusted keys are saved, like the file known_hosts does for `ssh`.
export interface HostKeyStore {
  /** The trusted fingerprint of this address, or null. */
  get(address: string): string | null
  set(address: string, fingerprint: string): void
}

/** For example "10.0.4.21:22" or "[::1]:22". */
export const addressOf = (host: string, port: number): string =>
  host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`

/** Same format as `ssh-keygen -lf`, so the user can compare them. */
function fingerprintOf(key: Buffer): string {
  return 'SHA256:' + createHash('sha256').update(key).digest('base64').replace(/=+$/, '')
}

/** The key starts with its type: a 4-byte length, then the name, e.g. "ssh-ed25519". */
function typeOf(key: Buffer): string {
  return key.toString('latin1', 4, 4 + key.readUInt32BE(0))
}

/** Returns true if the user trusts this server. Throws if its key has changed. */
export async function checkHostKey(
  parent: BrowserWindow,
  store: HostKeyStore,
  address: string,
  key: Buffer,
  signal: AbortSignal
): Promise<boolean> {
  const fingerprint = fingerprintOf(key)
  const known = store.get(address)
  if (known === fingerprint) return true
  if (known) {
    throw new UserError(
      `Blocked: the identity of ${address} has changed. ` +
        'Someone may be pretending to be this server, or it was reinstalled. ' +
        `New fingerprint: ${fingerprint}. If you know why it changed, right-click the server ` +
        'and choose “Forget Identity”.'
    )
  }

  const { response } = await dialog.showMessageBox(parent, {
    type: 'question',
    title: 'Unknown server',
    message: `Do you trust ${address}?`,
    detail:
      `${typeOf(key)}\n${fingerprint}\n\n` +
      'Compare this fingerprint with the real one from the server owner. ' +
      'Continue only if they are the same.',
    buttons: ['Cancel', 'Trust and continue'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    signal
  })
  if (response !== 1 || signal.aborted) return false

  store.set(address, fingerprint)
  return true
}
