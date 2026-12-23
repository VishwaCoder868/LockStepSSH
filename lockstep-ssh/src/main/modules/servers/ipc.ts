import { dialog, type BrowserWindow } from 'electron'
import { homedir } from 'os'
import { join } from 'path'
import { SERVERS, type FolderDetails, type ServerDetails } from '@contracts/servers'
import { handle } from '../../core/ipc'
import { blocked, isWholeNumber, noArguments, savedId } from '../../core/validation'
import type { ServerStore } from './serverStore'

export function registerServersIpc(store: ServerStore): void {
  handle(SERVERS.load, noArguments, () => store.load())
  handle(SERVERS.saveServer, withId(serverDetails), ({ id, details }) => {
    const { keyPath } = details
    const saved = id === null ? null : store.server(id)
    if (keyPath !== null && !chosenKeys.has(keyPath) && keyPath !== saved?.keyPath) {
      throw new Error('Message blocked: this key file was not chosen by the user')
    }
    return store.saveServer(id, details)
  })
  handle(SERVERS.removeServer, savedId, (id) => store.removeServer(id))
  handle(SERVERS.saveFolder, withId(folderDetails), ({ id, details }) =>
    store.saveFolder(id, details)
  )
  handle(SERVERS.removeFolder, savedId, (id) => store.removeFolder(id))
  handle(SERVERS.chooseKeyFile, noArguments, (_input, window) => chooseKeyFile(window))
}

// Key files the user picked in the file dialog. The UI cannot make us open any other file.
const chosenKeys = new Set<string>()

async function chooseKeyFile(window: BrowserWindow): Promise<string | null> {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    title: 'Choose your private key',
    defaultPath: join(homedir(), '.ssh'),
    properties: ['openFile', 'showHiddenFiles']
  })
  if (canceled || !filePaths[0]) return null
  chosenKeys.add(filePaths[0])
  return filePaths[0]
}

const idOrNull = (value: unknown): number | null => (value === null ? null : savedId([value]))

function withId<T>(parse: (value: Record<string, unknown>) => T) {
  return ([id, details, ...rest]: unknown[]): { id: number | null; details: T } => {
    if (rest.length > 0 || typeof details !== 'object' || details === null) throw blocked('request')
    return { id: idOrNull(id), details: parse(details as Record<string, unknown>) }
  }
}

function nameText(value: unknown): string {
  if (typeof value !== 'string' || !/^[^\p{Cc}]{1,64}$/u.test(value) || !value.trim()) {
    throw blocked('name')
  }
  return value.trim()
}

const folderDetails = ({ name, parentId }: Record<string, unknown>): FolderDetails => ({
  name: nameText(name),
  parentId: idOrNull(parentId)
})

function serverDetails(value: Record<string, unknown>): ServerDetails {
  const { name, host, port, username, keyPath, folderId } = value

  // Letters, digits, and the signs used in names, IPv4 and IPv6 addresses.
  if (typeof host !== 'string' || !/^[\p{L}\p{N}._:%-]{1,253}$/u.test(host)) throw blocked('host')
  if (!isWholeNumber(port, 1, 65535)) throw blocked('port')
  if (typeof username !== 'string' || !/^[^\s\p{Cc}]{1,64}$/u.test(username)) {
    throw blocked('username')
  }
  if (keyPath !== null && typeof keyPath !== 'string') throw blocked('key path')

  return { name: nameText(name), host, port, username, keyPath, folderId: idOrNull(folderId) }
}
