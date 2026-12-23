import type { BrowserWindow } from 'electron'
import type { Client } from 'ssh2'
import { askSecret } from '../secrets'
import { addressOf, checkHostKey, type HostKeyStore } from './hostKeys'
import { openConnection } from './openConnection'
import { loadPrivateKey } from './privateKey'

export interface LoginTarget {
  host: string
  port: number
  username: string
  /** null: log in with a password. */
  keyPath: string | null
}

/** Logs in to a server and asks the user for everything that is needed on the way. */
export async function connectToServer(
  window: BrowserWindow,
  { host, port, username, keyPath }: LoginTarget,
  hostKeys: HostKeyStore,
  signal: AbortSignal
): Promise<Client> {
  const address = addressOf(host, port)

  const privateKey = keyPath
    ? await loadPrivateKey(keyPath, (problem) =>
        askSecret(
          window,
          { title: 'Key passphrase', target: keyPath, label: 'Passphrase of this key', problem },
          signal
        )
      )
    : undefined

  return openConnection({
    host,
    port,
    username,
    privateKey,
    signal,
    checkHostKey: (key, popupSignal) => checkHostKey(window, hostKeys, address, key, popupSignal),
    askPassword: (problem, popupSignal) =>
      askSecret(
        window,
        { title: 'SSH password', target: `${username}@${address}`, label: 'Password', problem },
        popupSignal
      )
  })
}
