import { randomBytes } from 'crypto'
import { posix } from 'path'
import type { Client, FileEntryWithStats, SFTPWrapper, Stats } from 'ssh2'
import type { FileEntry } from '@contracts/files'
import type { FileBackend } from './backend'
import { FileError } from './errors'

// Error numbers defined by the SFTP protocol.
const MISSING = 2
const DENIED = 3

const codeOf = (error: unknown): unknown => (error as { code?: unknown }).code

function toFileError(error: unknown, path: string, fallback: string): FileError {
  if (error instanceof FileError) return error
  if (codeOf(error) === MISSING) return new FileError('missing', `Not found: ${path}`)
  if (codeOf(error) === DENIED) {
    return new FileError(
      'denied',
      `Permission denied: ${path}. To work as root, type sudo -i (or su -) in the terminal.`
    )
  }
  return new FileError('other', `${fallback}: ${path}`)
}

/**
 * SFTP itself has only owner numbers. OpenSSH also sends a line like `ls -l` with the name:
 * "-rw-r--r--    1 root     root          220 Mar 31  2024 .bashrc"
 */
function readLongName(line: string): { permissions: string; owner: string } {
  const match = /^([a-zA-Z-][rwxsStT-]{9})\S*\s+\S+\s+(\S+)\s/.exec(line)
  return { permissions: match?.[1] ?? '', owner: match?.[2] ?? '' }
}

type Callback<T> = (error: Error | null | undefined, value: T) => void

/** Files over SFTP. The server always runs this as the user who logged in. */
export class SftpBackend implements FileBackend {
  private channel: Promise<SFTPWrapper> | null = null

  constructor(private readonly client: Client) {}

  async home(): Promise<string> {
    try {
      return await this.call<string>((sftp, done) => sftp.realpath('.', done))
    } catch (error) {
      throw toFileError(error, '~', 'Cannot find the home folder')
    }
  }

  async list(path: string): Promise<FileEntry[]> {
    try {
      const items = await this.call<FileEntryWithStats[]>((sftp, done) => sftp.readdir(path, done))
      return await Promise.all(items.map((item) => this.describe(path, item)))
    } catch (error) {
      throw toFileError(error, path, 'Cannot open this folder')
    }
  }

  private async describe(folder: string, item: FileEntryWithStats): Promise<FileEntry> {
    const isLink = item.attrs.isSymbolicLink()
    // For a link, look at the file or folder it points to. A broken link stays 'other'.
    const target = isLink
      ? await this.stat(posix.join(folder, item.filename)).catch(() => null)
      : item.attrs
    const kind = target?.isDirectory() ? 'folder' : target?.isFile() ? 'file' : 'other'
    return {
      name: item.filename,
      kind,
      isLink,
      size: target?.size ?? 0,
      ...readLongName(item.longname),
      modified: item.attrs.mtime
    }
  }

  async read(path: string, maxBytes: number): Promise<Buffer> {
    try {
      const stats = await this.stat(path)
      // Reading a device or a pipe could wait forever.
      if (!stats.isFile()) throw new FileError('other', `This is not a normal file: ${path}`)

      // The size can be wrong (files in /proc say 0), so count while reading.
      const sftp = await this.open()
      const chunks: Buffer[] = []
      let total = 0
      for await (const chunk of sftp.createReadStream(path)) {
        total += chunk.length
        if (total > maxBytes) {
          const limit = Math.floor(maxBytes / 1024 / 1024)
          throw new FileError('other', `This file is bigger than ${limit} MB: ${path}`)
        }
        chunks.push(chunk)
      }
      return Buffer.concat(chunks)
    } catch (error) {
      throw toFileError(error, path, 'Cannot read this file')
    }
  }

  async create(path: string): Promise<void> {
    try {
      // 'x' means: fail if it already exists.
      await this.writeAll(path, Buffer.alloc(0), 'wx')
    } catch (error) {
      if (await this.lstat(path).catch(() => null)) {
        throw new FileError('other', `This name is already used: ${path}`)
      }
      throw toFileError(error, path, 'Cannot create this file')
    }
  }

  async remove(path: string): Promise<void> {
    let isFolder = false
    try {
      // lstat looks at a link itself, so we never delete what it points to.
      isFolder = (await this.lstat(path)).isDirectory()
      await this.call<void>((sftp, done) =>
        isFolder
          ? sftp.rmdir(path, done as Callback<void>)
          : sftp.unlink(path, done as Callback<void>)
      )
    } catch (error) {
      throw toFileError(error, path, isFolder ? 'This folder is not empty' : 'Cannot delete')
    }
  }

  async write(path: string, data: Buffer): Promise<void> {
    try {
      // If `path` is a link, change the real file and keep the link.
      const target = await this.call<string>((sftp, done) => sftp.realpath(path, done))
      const original = await this.stat(target).catch((error) => {
        if (codeOf(error) === MISSING) return null
        throw error
      })
      if (original && (await this.replace(target, data, original))) return
      await this.writeAll(target, data, 'w')
    } catch (error) {
      throw toFileError(error, path, 'Cannot save this file')
    }
  }

  /**
   * The safe way to save: write a new file next to the old one, then swap them.
   * If the network breaks in the middle, the old file is still complete.
   *
   * Returns false if a swap is not possible here without changing the file's owner.
   * Then the caller must write into the old file directly.
   */
  private async replace(target: string, data: Buffer, original: Stats): Promise<boolean> {
    const name = `.${posix.basename(target)}.lockstep-${randomBytes(4).toString('hex')}`
    const temporary = posix.join(posix.dirname(target), name)

    try {
      // Private at first (0o600), because the content may be secret.
      await this.writeAll(temporary, data, 'wx', 0o600)
    } catch (error) {
      if (codeOf(error) === DENIED) return false // we may edit the file, but not its folder
      // For example a full disk. Stop here: the old file is not touched.
      await this.discard(temporary)
      throw error
    }

    try {
      const created = await this.stat(temporary)
      const sameOwner = created.uid === original.uid && created.gid === original.gid
      if (sameOwner && (await this.mayWrite(target))) {
        await this.call<void>((sftp, done) =>
          sftp.chmod(temporary, original.mode & 0o7777, done as Callback<void>)
        )
        await this.call<void>((sftp, done) =>
          sftp.ext_openssh_rename(temporary, target, done as Callback<void>)
        )
        return true
      }
    } catch {
      // The server does not support this. Use the direct way.
    }
    await this.discard(temporary)
    return false
  }

  /** A swap would work even on a read-only file. Respect the read-only setting. */
  private async mayWrite(path: string): Promise<boolean> {
    try {
      const handle = await this.call<Buffer>((sftp, done) => sftp.open(path, 'r+', done))
      await this.call<void>((sftp, done) => sftp.close(handle, done as Callback<void>))
      return true
    } catch {
      return false
    }
  }

  private async discard(path: string): Promise<void> {
    await this.call<void>((sftp, done) => sftp.unlink(path, done as Callback<void>)).catch(() => {})
  }

  private writeAll(path: string, data: Buffer, flag: 'w' | 'wx', mode = 0o666): Promise<void> {
    return this.call<void>((sftp, done) =>
      sftp.writeFile(path, data, { flag, mode }, done as Callback<void>)
    )
  }

  private stat(path: string): Promise<Stats> {
    return this.call<Stats>((sftp, done) => sftp.stat(path, done))
  }

  private lstat(path: string): Promise<Stats> {
    return this.call<Stats>((sftp, done) => sftp.lstat(path, done))
  }

  /** Runs one SFTP request and turns its callback into a promise. */
  private async call<T>(run: (sftp: SFTPWrapper, done: Callback<T>) => void): Promise<T> {
    const sftp = await this.open()
    return new Promise((resolve, reject) => {
      run(sftp, (error, value) => (error ? reject(error) : resolve(value)))
    })
  }

  /** Opens the SFTP channel once, at the first file action. */
  private open(): Promise<SFTPWrapper> {
    this.channel ??= new Promise<SFTPWrapper>((resolve, reject) => {
      const failed = (): void => {
        this.channel = null // the next action tries again
        reject(new FileError('other', 'This server does not allow file access (SFTP).'))
      }
      try {
        this.client.sftp((error, sftp) => {
          if (error) return failed()
          sftp.on('close', () => (this.channel = null))
          resolve(sftp)
        })
      } catch {
        failed()
      }
    })
    return this.channel
  }
}
