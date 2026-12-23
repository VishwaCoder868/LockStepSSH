// Files module: messages between the UI and the backend.

export const FILES = {
  list: 'fs:list',
  read: 'fs:read',
  save: 'fs:save',
  create: 'fs:create',
  remove: 'fs:delete'
} as const

export interface FileEntry {
  name: string
  /** A link to a folder has kind 'folder' and isLink true. */
  kind: 'folder' | 'file' | 'other'
  isLink: boolean
  size: number
  /** For example "-rw-r--r--". Empty if the server does not tell. */
  permissions: string
  /** Empty if the server does not tell. */
  owner: string
  /** Last change, in seconds since 1970. */
  modified: number
}

export interface Folder {
  path: string
  entries: FileEntry[]
}

export interface OpenedFile {
  path: string
  text: string
  /** Identifies this exact content. Saving uses it to notice changes by someone else. */
  version: string
}

export interface SaveRequest {
  path: string
  text: string
  /** The version we opened, or null to save even if the file has changed. */
  version: string | null
}

export type FileProblem = 'denied' | 'missing' | 'changed' | 'cancelled' | 'other'

/** File actions fail often (no permission, deleted file), so a failure is a normal answer. */
export type FileResult<T> =
  { ok: true; value: T } | { ok: false; problem: FileProblem; message: string }

export interface FilesApi {
  /** Lists a folder. null means the home folder. */
  list(sessionId: string, path: string | null): Promise<FileResult<Folder>>
  read(sessionId: string, path: string): Promise<FileResult<OpenedFile>>
  /** Returns the new version. */
  save(sessionId: string, request: SaveRequest): Promise<FileResult<string>>
  /** Creates an empty file. Never replaces an existing one. */
  create(sessionId: string, path: string): Promise<FileResult<void>>
  /** Deletes a file, a link or an empty folder. The backend asks the user first. */
  remove(sessionId: string, path: string): Promise<FileResult<void>>
}
