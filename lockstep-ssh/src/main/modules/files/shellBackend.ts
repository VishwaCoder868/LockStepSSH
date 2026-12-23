import { randomBytes } from 'crypto'
import type { FileEntry } from '@contracts/files'
import { quote } from '../../core/quote'
import type { FileBackend } from './backend'
import { FileError } from './errors'

/** Runs a command on the server as one user. */
export interface CommandRunner {
  run(
    command: string,
    input?: Buffer
  ): Promise<{ output: Buffer; exitCode: number; errors: string }>
}

// Our own exit codes. Programs normally use small numbers.
const NOT_A_FILE = 71
const NAME_USED = 72
const NOT_A_FOLDER = 73
const INCOMPLETE = 74

/**
 * Files through a shell. SFTP always works as the login user, so this is the way to work
 * as root or another user. `path` always comes in through quote(), never directly.
 */
export class ShellBackend implements FileBackend {
  constructor(private readonly shell: CommandRunner) {}

  async home(): Promise<string> {
    const output = await this.run('cd && pwd', '~', 'Cannot find the home folder')
    return output.toString('utf8').replace(/\n$/, '')
  }

  async list(path: string): Promise<FileEntry[]> {
    // %y: kind, %Y: kind of the link's target, %f: name. The name is last: it may contain tabs.
    const output = await this.run(
      `p=${quote(path)}; [ ! -e "$p" ] || [ -d "$p" ] || exit ${NOT_A_FOLDER}
       find -H "$p" -mindepth 1 -maxdepth 1 -printf '%y\\t%Y\\t%s\\t%T@\\t%u\\t%M\\t%f\\0' && exit 0
       # A file can disappear while we look, for example in /proc. Then the rest is still correct.
       ls -A -- "$p" >/dev/null`,
      path,
      'Cannot open this folder'
    )
    return parseList(output)
  }

  async read(path: string, maxBytes: number): Promise<Buffer> {
    const output = await this.run(
      `p=${quote(path)}; [ ! -e "$p" ] || [ -f "$p" ] || exit ${NOT_A_FILE}
       head -c ${maxBytes + 1} < "$p"`,
      path,
      'Cannot read this file'
    )
    if (output.length > maxBytes) {
      const limit = Math.floor(maxBytes / 1024 / 1024)
      throw new FileError('other', `This file is bigger than ${limit} MB: ${path}`)
    }
    return output
  }

  async create(path: string): Promise<void> {
    // `set -C`: never replace a file, even if it appears in this moment.
    await this.run(
      `p=${quote(path)}; if [ -e "$p" ] || [ -L "$p" ]; then exit ${NAME_USED}; fi
       set -C; : > "$p"`,
      path,
      'Cannot create this file'
    )
  }

  async remove(path: string): Promise<void> {
    // A link is removed itself, never what it points to. rmdir removes only empty folders.
    await this.run(
      `p=${quote(path)}; if [ -d "$p" ] && [ ! -L "$p" ]; then rmdir -- "$p"; else rm -- "$p"; fi`,
      path,
      'Cannot delete'
    )
  }

  async write(path: string, data: Buffer): Promise<void> {
    // $(...) removes line ends, so the command below could change a different file.
    if (path.endsWith('\n')) throw new FileError('other', 'This file name is not supported.')
    await this.run(saveCommand(path, data.length), path, 'Cannot save this file', data)
  }

  private async run(
    command: string,
    path: string,
    fallback: string,
    input?: Buffer
  ): Promise<Buffer> {
    const { output, exitCode, errors } = await this.shell.run(command, input).catch((error) => {
      throw new FileError('other', (error as Error).message)
    })
    if (exitCode === 0) return output
    if (exitCode === NOT_A_FILE) throw new FileError('other', `This is not a normal file: ${path}`)
    if (exitCode === NAME_USED) throw new FileError('other', `This name is already used: ${path}`)
    if (exitCode === NOT_A_FOLDER) throw new FileError('other', `This is not a folder: ${path}`)
    if (exitCode === INCOMPLETE) {
      throw new FileError('other', 'Not saved: the server did not get the whole text.')
    }
    if (/Permission denied|not permitted/i.test(errors)) {
      throw new FileError('denied', `Permission denied: ${path}`)
    }
    if (/No such file/i.test(errors)) throw new FileError('missing', `Not found: ${path}`)
    if (/not empty/i.test(errors)) throw new FileError('other', `This folder is not empty: ${path}`)
    if (/No space left/i.test(errors))
      throw new FileError('other', 'The disk of the server is full.')
    if (/Read-only file system/i.test(errors)) {
      throw new FileError('other', `This disk is read-only: ${path}`)
    }
    throw new FileError('other', `${fallback}: ${path}`)
  }
}

/**
 * Saves in three steps, so a broken network can never leave half a file:
 *   1. Write everything into a private temporary file, and check its size.
 *   2. Give it the owner and permissions of the old file, and swap the two.
 *   3. If a swap would lose something (owner, a second name of the file, SELinux label),
 *      copy the text into the old file instead.
 */
function saveCommand(path: string, size: number): string {
  const suffix = `.lockstep-${randomBytes(4).toString('hex')}`
  return `
    t=$(readlink -f -- ${quote(path)}) || exit 1
    [ ! -e "$t" ] || [ -f "$t" ] || exit ${NOT_A_FILE}
    tmp="$(dirname -- "$t")/.$(basename -- "$t")${suffix}"; near=yes
    if ! (umask 077; set -C; : > "$tmp") 2>/dev/null; then tmp=$(mktemp) || exit 1; near=no; fi
    trap 'rm -f -- "$tmp"' EXIT; trap 'exit 1' HUP INT TERM
    base64 -d > "$tmp" || exit 1
    [ "$(stat -c %s -- "$tmp")" = ${size} ] || exit ${INCOMPLETE}
    if [ $near = yes ] && [ -e "$t" ] && [ -w "$t" ] && [ ! -e /sys/fs/selinux/enforce ] &&
       [ "$(stat -c %h -- "$t")" = 1 ] &&
       { cp --attributes-only --preserve=mode,ownership,xattr -- "$t" "$tmp" ||
         cp --attributes-only --preserve=mode,ownership -- "$t" "$tmp"; } 2>/dev/null &&
       [ "$(stat -c %u:%g:%a:${size} -- "$t")" = "$(stat -c %u:%g:%a:%s -- "$tmp")" ]
    then mv -f -- "$tmp" "$t"
    else cat "$tmp" > "$t"; fi`
}

const KINDS: Record<string, FileEntry['kind']> = { d: 'folder', f: 'file' }

export function parseList(output: Buffer): FileEntry[] {
  return output
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [kind, targetKind, size, modified, owner, permissions, ...name] = line.split('\t')
      const isLink = kind === 'l'
      return {
        name: name.join('\t'),
        kind: KINDS[isLink ? targetKind : kind] ?? 'other',
        isLink,
        size: Number(size),
        permissions,
        owner,
        modified: Math.floor(Number(modified))
      }
    })
}
