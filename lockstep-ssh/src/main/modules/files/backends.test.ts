import { spawn } from 'child_process'
import * as fs from 'fs'
import { userInfo, tmpdir } from 'os'
import { basename, join } from 'path'
import type { Client } from 'ssh2'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { FileBackend } from './backend'
import { SftpBackend } from './sftpBackend'
import { ShellBackend, type CommandRunner } from './shellBackend'

// Both backends must do the same thing, so they run the same tests, with real files in a
// temporary folder of this computer. Windows has no `sh` and other permissions: skipped there.
const isWindows = process.platform === 'win32'
const isRoot = !isWindows && userInfo().uid === 0 // root may do everything

type Done = (error: unknown, value?: unknown) => void
type AnyFunction = (...args: unknown[]) => void

/** Changes that a test makes to the SFTP server. */
let sftpChanges: Record<string, AnyFunction>

/** An SFTP server in a few lines: every request goes to the local disk. */
function localSftp(): SftpBackend {
  const codes: Record<string, number> = { ENOENT: 2, EACCES: 3, EPERM: 3 }
  const local =
    (action: AnyFunction): AnyFunction =>
    (...args) => {
      const done = args.pop() as Done
      action(...args, (error: NodeJS.ErrnoException | null, value: unknown) =>
        error ? done({ code: codes[error.code ?? ''] ?? 4 }) : done(null, value)
      )
    }
  const inSeconds = (stats: fs.Stats): fs.Stats =>
    Object.create(stats, { mtime: { value: Math.floor(stats.mtimeMs / 1000) } })

  const sftp = {
    on: () => {},
    stat: local(fs.stat as AnyFunction),
    lstat: local(fs.lstat as AnyFunction),
    realpath: local(fs.realpath as unknown as AnyFunction),
    open: local(fs.open as AnyFunction),
    close: local(fs.close as AnyFunction),
    unlink: local(fs.unlink as AnyFunction),
    rmdir: local(fs.rmdir as AnyFunction),
    chmod: local(fs.chmod as AnyFunction),
    writeFile: local(fs.writeFile as AnyFunction),
    ext_openssh_rename: local(fs.rename as AnyFunction),
    createReadStream: async function* (path: string) {
      try {
        yield* fs.createReadStream(path)
      } catch (error) {
        throw { code: codes[(error as NodeJS.ErrnoException).code ?? ''] ?? 4 }
      }
    },
    readdir: local(((path: string, done: Done) =>
      fs.readdir(path, (error, names) => {
        if (error) return done(error)
        done(
          null,
          names.map((filename) => ({
            filename,
            longname: `-rw-r--r--    1 someone  staff   5 Mar 31  2024 ${filename}`,
            attrs: inSeconds(fs.lstatSync(join(path, filename)))
          }))
        )
      })) as AnyFunction),
    ...sftpChanges
  }
  return new SftpBackend({
    sftp: (done: Done) => done(undefined, sftp)
  } as unknown as Client)
}

/** Runs the commands in a local `sh`. The input arrives as base64, like on the server. */
const localShell: CommandRunner = {
  run: (command, input = Buffer.alloc(0)) =>
    new Promise((resolve) => {
      const child = spawn('sh', ['-c', command], { env: { ...process.env, LC_ALL: 'C' } })
      const output: Buffer[] = []
      let errors = ''
      child.stdout.on('data', (data) => output.push(data))
      child.stderr.on('data', (data) => (errors += data))
      child.on('close', (code) =>
        resolve({ output: Buffer.concat(output), exitCode: code ?? 1, errors })
      )
      child.stdin.on('error', () => {}) // the command did not read its input
      child.stdin.end(input.toString('base64'))
    })
}

const STRANGE_NAME = `it's "a" $(touch bad) ;-) தமிழ்`
let folder: string
const at = (...names: string[]): string => join(folder, ...names)
const put = (name: string, text = 'old', mode = 0o644): string => {
  fs.writeFileSync(at(name), text)
  fs.chmodSync(at(name), mode)
  return at(name)
}
const textOf = (name: string): string => fs.readFileSync(at(name), 'utf8')
const modeOf = (name: string): number => fs.statSync(at(name)).mode & 0o7777

beforeEach(() => {
  sftpChanges = {}
  folder = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'lockstep-files-')))
})
afterEach(() => {
  fs.chmodSync(folder, 0o755)
  fs.rmSync(folder, { recursive: true })
})

describe.skipIf(isWindows).each<[string, () => FileBackend]>([
  ['SftpBackend', localSftp],
  ['ShellBackend', () => new ShellBackend(localShell)]
])('%s', (_name, create) => {
  let files: FileBackend
  beforeEach(() => {
    files = create()
  })

  test('lists files, folders and links', async () => {
    put(STRANGE_NAME, 'hello')
    fs.mkdirSync(at('folder'))
    fs.symlinkSync(at('folder'), at('to folder'))
    fs.symlinkSync(at('nowhere'), at('broken'))
    const entries = await files.list(folder)
    const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry]))
    expect(Object.keys(byName).sort()).toEqual(
      [STRANGE_NAME, 'broken', 'folder', 'to folder'].sort()
    )
    expect(byName[STRANGE_NAME]).toMatchObject({ kind: 'file', isLink: false, size: 5 })
    expect(byName[STRANGE_NAME].permissions).toBe('-rw-r--r--')
    expect(byName[STRANGE_NAME].owner).not.toBe('')
    expect(Math.abs(byName[STRANGE_NAME].modified - Date.now() / 1000)).toBeLessThan(60)
    expect(byName['folder']).toMatchObject({ kind: 'folder', isLink: false })
    expect(byName['to folder']).toMatchObject({ kind: 'folder', isLink: true })
    expect(byName['broken']).toMatchObject({ kind: 'other', isLink: true })
  })

  test('reads every byte', async () => {
    const bytes = Buffer.from(Array.from({ length: 200_000 }, (_, index) => index % 256))
    fs.writeFileSync(at('data'), bytes)
    expect((await files.read(at('data'), 1024 * 1024)).equals(bytes)).toBe(true)
  })

  test('refuses files above the limit', async () => {
    fs.writeFileSync(at('big'), Buffer.alloc(1024 * 1024 + 1))
    await expect(files.read(at('big'), 1024 * 1024)).rejects.toThrow('bigger than 1 MB')
  })

  test('refuses to read a folder, and says if something is missing', async () => {
    await expect(files.read(folder, 100)).rejects.toThrow('not a normal file')
    await expect(files.read(at('no'), 100)).rejects.toMatchObject({ problem: 'missing' })
    await expect(files.list(at('no'))).rejects.toMatchObject({ problem: 'missing' })
    await expect(files.remove(at('no'))).rejects.toMatchObject({ problem: 'missing' })
  })

  test.skipIf(isRoot)('says "Permission denied"', async () => {
    put('secret', 'x', 0o000)
    fs.mkdirSync(at('closed'), { mode: 0o000 })
    const denied = { problem: 'denied' }
    await expect(files.read(at('secret'), 100)).rejects.toMatchObject(denied)
    await expect(files.list(at('closed'))).rejects.toMatchObject(denied)
    fs.chmodSync(folder, 0o555)
    await expect(files.create(at('new'))).rejects.toMatchObject(denied)
    await expect(files.remove(at('secret'))).rejects.toMatchObject(denied)
    fs.chmodSync(at('closed'), 0o755) // so it can be cleaned up
  })

  test('creates an empty file, but never replaces one', async () => {
    await files.create(at(STRANGE_NAME))
    expect(textOf(STRANGE_NAME)).toBe('')
    put('used')
    await expect(files.create(at('used'))).rejects.toThrow('already used')
    expect(textOf('used')).toBe('old')
    fs.symlinkSync(at('nowhere'), at('broken'))
    await expect(files.create(at('broken'))).rejects.toThrow('already used')
  })

  test('deletes a link, never its target', async () => {
    put('target')
    fs.mkdirSync(at('folder'))
    fs.symlinkSync(at('target'), at('to file'))
    fs.symlinkSync(at('folder'), at('to folder'))
    await files.remove(at('to file'))
    await files.remove(at('to folder'))
    expect(fs.readdirSync(folder).sort()).toEqual(['folder', 'target'])
  })

  test('deletes only empty folders', async () => {
    fs.mkdirSync(at('folder'))
    put('folder/file')
    await expect(files.remove(at('folder'))).rejects.toThrow('not empty')
    expect(textOf('folder/file')).toBe('old')
    await files.remove(at('folder/file'))
    await files.remove(at('folder'))
    expect(fs.readdirSync(folder)).toEqual([])
  })

  test('saves, keeps the permissions, and leaves nothing behind', async () => {
    const text = 'new தமிழ்\n'.repeat(20_000)
    put(STRANGE_NAME, 'old', 0o640)
    await files.write(at(STRANGE_NAME), Buffer.from(text))
    expect(textOf(STRANGE_NAME)).toBe(text)
    expect(modeOf(STRANGE_NAME)).toBe(0o640)
    expect(fs.readdirSync(folder)).toEqual([STRANGE_NAME])
  })

  test('saves an empty text', async () => {
    put('file')
    await files.write(at('file'), Buffer.alloc(0))
    expect(textOf('file')).toBe('')
  })

  test('saves through a link, and keeps the link', async () => {
    put('target')
    fs.symlinkSync(at('target'), at('link'))
    await files.write(at('link'), Buffer.from('new'))
    expect(textOf('target')).toBe('new')
    expect(fs.lstatSync(at('link')).isSymbolicLink()).toBe(true)
  })

  test.skipIf(isRoot)('respects a read-only file', async () => {
    put('file', 'old', 0o444)
    await expect(files.write(at('file'), Buffer.from('new'))).rejects.toMatchObject({
      problem: 'denied'
    })
    expect(textOf('file')).toBe('old')
    expect(fs.readdirSync(folder)).toEqual(['file'])
  })

  test.skipIf(isRoot)('saves a file in a folder where we may create nothing', async () => {
    put('file')
    fs.chmodSync(folder, 0o555)
    await files.write(at('file'), Buffer.from('new'))
    expect(textOf('file')).toBe('new')
  })
})

describe.skipIf(isWindows)('only SftpBackend', () => {
  const FULL = { code: 4 }

  test('a full disk leaves the old file alone', async () => {
    put('file')
    sftpChanges.writeFile = (path, data, _options, done) => {
      fs.writeFileSync(path as string, (data as Buffer).subarray(0, 1)) // half of it
      ;(done as Done)(FULL)
    }
    await expect(localSftp().write(at('file'), Buffer.from('new'))).rejects.toThrow(
      'Cannot save this file'
    )
    expect(textOf('file')).toBe('old')
    expect(fs.readdirSync(folder)).toEqual(['file'])
  })

  test('works without the rename extension of OpenSSH', async () => {
    put('file')
    sftpChanges.ext_openssh_rename = () => {
      throw new Error('Server does not support this extended request')
    }
    await localSftp().write(at('file'), Buffer.from('new'))
    expect(textOf('file')).toBe('new')
    expect(fs.readdirSync(folder)).toEqual(['file'])
  })

  test('the temporary file is private', async () => {
    put('file')
    const modes: unknown[] = []
    sftpChanges.writeFile = (path, data, options, done) => {
      modes.push([basename(path as string).startsWith('.file.lockstep-'), options])
      fs.writeFile(path as string, data as Buffer, options as fs.WriteFileOptions, done as never)
    }
    await localSftp().write(at('file'), Buffer.from('new'))
    expect(modes).toEqual([[true, { flag: 'wx', mode: 0o600 }]])
  })

  test('says it if the server has no SFTP, and tries again next time', async () => {
    let calls = 0
    const client = { sftp: (done: Done) => setImmediate(() => (calls++, done(new Error('no')))) }
    const files = new SftpBackend(client as unknown as Client)
    await expect(files.list('/')).rejects.toThrow('does not allow file access')
    await expect(files.list('/')).rejects.toThrow('does not allow file access')
    expect(calls).toBe(2)
  })
})

describe.skipIf(isWindows)('only ShellBackend', () => {
  test('keeps both names of a file', async () => {
    put('one')
    fs.linkSync(at('one'), at('two'))
    await new ShellBackend(localShell).write(at('one'), Buffer.from('new'))
    expect(textOf('two')).toBe('new')
    expect(fs.readdirSync(folder)).toEqual(['one', 'two'])
  })

  test('half of the text is never saved', async () => {
    put('file')
    const broken: CommandRunner = {
      run: (command, input) => localShell.run(command, input?.subarray(0, 3))
    }
    await expect(
      new ShellBackend(broken).write(at('file'), Buffer.from('the new text'))
    ).rejects.toThrow('did not get the whole text')
    expect(textOf('file')).toBe('old')
    expect(fs.readdirSync(folder)).toEqual(['file'])
  })

  test('a name with a line end could mean another file, so it is refused', async () => {
    await expect(
      new ShellBackend(localShell).write(at('file\n'), Buffer.from('new'))
    ).rejects.toThrow('not supported')
    expect(fs.readdirSync(folder)).toEqual([])
  })

  test.each([
    ['No space left on device', 'The disk of the server is full.'],
    ['Read-only file system', 'This disk is read-only'],
    ['something else', 'Cannot save this file']
  ])('explains %j', async (errors, message) => {
    const failing: CommandRunner = {
      run: async () => ({ output: Buffer.alloc(0), exitCode: 1, errors })
    }
    await expect(new ShellBackend(failing).write('/x', Buffer.alloc(0))).rejects.toThrow(message)
  })
})
