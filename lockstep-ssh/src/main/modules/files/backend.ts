import type { FileEntry } from '@contracts/files'

/**
 * The basic file actions. There are two versions:
 * - SftpBackend: works as the user who logged in.
 * - ShellBackend: works as the user we switched to, for example root.
 * The rest of the app does not need to know which one is active.
 *
 * Every action throws a FileError if it fails.
 */
export interface FileBackend {
  home(): Promise<string>
  list(path: string): Promise<FileEntry[]>
  /** Reads a normal file. Fails if it is bigger than `maxBytes`. */
  read(path: string, maxBytes: number): Promise<Buffer>
  /** Replaces the content. Keeps the owner and permissions. */
  write(path: string, data: Buffer): Promise<void>
  /** Creates an empty file. Fails if the name is already used. */
  create(path: string): Promise<void>
  /** Deletes a file, a link or an empty folder. */
  remove(path: string): Promise<void>
}
