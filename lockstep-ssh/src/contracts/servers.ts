// Servers module: the saved servers and their folders.
// Passwords are never part of these messages, and they are not saved here.

export const SERVERS = {
  load: 'servers:load',
  saveServer: 'servers:save',
  removeServer: 'servers:remove',
  saveFolder: 'servers:save-folder',
  removeFolder: 'servers:remove-folder',
  chooseKeyFile: 'key:choose'
} as const

/** What the user types in the server dialog. */
export interface ServerDetails {
  name: string
  host: string
  port: number
  username: string
  /** Path of a key chosen with chooseKeyFile(), or null to use a password. */
  keyPath: string | null
  /** null: not in a folder. */
  folderId: number | null
}

export interface SavedServer extends ServerDetails {
  id: number
}

export interface FolderDetails {
  name: string
  /** The folder around this one, or null at the top level. */
  parentId: number | null
}

export interface ServerFolder extends FolderDetails {
  id: number
}

/** Everything that is saved. Both lists are sorted by name. */
export interface ServerLibrary {
  folders: ServerFolder[]
  servers: SavedServer[]
}

export interface ServersApi {
  load(): Promise<ServerLibrary>
  /** Use id null for a new server. Returns its id. */
  saveServer(id: number | null, details: ServerDetails): Promise<number>
  removeServer(id: number): Promise<void>
  /** Use id null for a new folder. Returns its id. An existing folder keeps its place. */
  saveFolder(id: number | null, details: FolderDetails): Promise<number>
  /** Its servers and folders are not deleted. They move one level up. */
  removeFolder(id: number): Promise<void>
  chooseKeyFile(): Promise<string | null>
}
