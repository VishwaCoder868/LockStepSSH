import { createHash } from 'crypto'
import { posix } from 'path'
import type { Folder, OpenedFile, SaveRequest } from '@contracts/files'
import type { FileBackend } from './backend'
import { FileError } from './errors'

const MAX_EDIT_BYTES = 5 * 1024 * 1024

const versionOf = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

/** The rules for editing files. They are the same for every backend. */
export class FileService {
  constructor(private readonly backend: FileBackend) {}

  async list(path: string | null): Promise<Folder> {
    // resolve() also cleans the path: '/home/nopass/../x/' becomes '/home/x'.
    const folder = posix.resolve('/', path ?? (await this.backend.home()))
    const entries = await this.backend.list(folder)
    entries.sort(
      (a, b) =>
        Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.name.localeCompare(b.name)
    )
    return { path: folder, entries }
  }

  async open(path: string): Promise<OpenedFile> {
    const data = await this.backend.read(path, MAX_EDIT_BYTES)
    return { path, text: decodeText(data), version: versionOf(data) }
  }

  async save({ path, text, version }: SaveRequest): Promise<string> {
    if (version !== null) await this.checkUnchanged(path, version)
    const data = Buffer.from(text, 'utf8')
    await this.backend.write(path, data)
    return versionOf(data)
  }

  create(path: string): Promise<void> {
    return this.backend.create(path)
  }

  remove(path: string): Promise<void> {
    return this.backend.remove(path)
  }

  /** Someone else may have edited the file since we opened it. Do not destroy their work. */
  private async checkUnchanged(path: string, version: string): Promise<void> {
    let current: Buffer
    try {
      current = await this.backend.read(path, MAX_EDIT_BYTES)
    } catch (error) {
      if (error instanceof FileError && error.problem === 'missing') {
        throw new FileError('changed', 'This file was deleted on the server.')
      }
      throw error
    }
    if (versionOf(current) !== version) {
      throw new FileError('changed', 'This file was changed on the server after you opened it.')
    }
  }
}

/** Refuses files that are not UTF-8 text. Saving them from an editor would damage them. */
function decodeText(data: Buffer): string {
  const notText = new FileError('other', 'This is not a UTF-8 text file, so it cannot be edited.')
  if (data.includes(0)) throw notText
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
  } catch {
    throw notText
  }
}
