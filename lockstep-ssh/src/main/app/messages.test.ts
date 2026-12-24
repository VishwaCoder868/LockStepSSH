// What can the UI ask the backend to do? These tests send real messages to the real handlers,
// also bad ones, as if the UI was taken over by an attacker.

import type { BrowserWindow } from 'electron'
import { beforeEach, expect, test, vi } from 'vitest'
import { CONNECTION } from '@contracts/connection'
import { FILES } from '@contracts/files'
import { SERVERS } from '@contracts/servers'
import { TERMINAL } from '@contracts/terminal'

type Handler = (event: unknown, ...args: unknown[]) => unknown

const fake = vi.hoisted(() => ({
  handlers: new Map<string, Handler>(),
  window: {},
  showMessageBox: vi.fn(),
  showOpenDialog: vi.fn()
}))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, run: Handler) => fake.handlers.set(channel, run) },
  BrowserWindow: { fromWebContents: () => fake.window },
  dialog: { showMessageBox: fake.showMessageBox, showOpenDialog: fake.showOpenDialog },
  clipboard: { writeText: vi.fn() }
}))
vi.mock('../core/window', () => ({ isPage: (url: string) => url === 'our page' }))

import { registerConnectionIpc } from '../modules/connection'
import { registerFilesIpc, type SessionFiles } from '../modules/files'
import { registerServersIpc, type ServerStore } from '../modules/servers'
import { registerTerminalIpc, type TerminalSession } from '../modules/terminal'

const SESSION = '0b7e6a52-3c1d-4f0e-9a2b-5d8c7e6f1a23'
const OTHER_SESSION = '1b7e6a52-3c1d-4f0e-9a2b-5d8c7e6f1a23'
const OUR_PAGE = { senderFrame: { url: 'our page', parent: null } }

/** Sends a message like the UI does. */
const send = async (channel: string, ...args: unknown[]): Promise<unknown> =>
  fake.handlers.get(channel)!(OUR_PAGE, ...args)

const files = { list: vi.fn(), open: vi.fn(), save: vi.fn(), create: vi.fn(), remove: vi.fn() }
const terminal = { start: vi.fn(), write: vi.fn(), resize: vi.fn(), shown: vi.fn() }
const connection = { connect: vi.fn(), disconnect: vi.fn(), forgetIdentity: vi.fn() }
const store = { server: vi.fn(), saveServer: vi.fn(), saveFolder: vi.fn(), load: vi.fn() }
let open: SessionFiles | undefined

registerFilesIpc((id) => (id === SESSION ? open : undefined))
registerTerminalIpc((id) => (id === SESSION ? (terminal as unknown as TerminalSession) : undefined))
registerConnectionIpc(connection)
registerServersIpc(store as unknown as ServerStore)

beforeEach(() => {
  vi.resetAllMocks()
  open = { files, server: 'web-1', user: 'root' } as unknown as SessionFiles
})

const server = {
  name: 'Web',
  host: 'example.com',
  port: 22,
  username: 'dev',
  keyPath: null,
  folderId: null
}

test('only our own page, in the top frame, can send messages', () => {
  const run = fake.handlers.get(FILES.list)!
  for (const senderFrame of [
    null,
    { url: 'https://example.com', parent: null },
    { url: 'our page', parent: {} }
  ]) {
    expect(() => run({ senderFrame }, SESSION, '/')).toThrow('unknown sender')
  }
  expect(files.list).not.toHaveBeenCalled()
})

test('there is no message that runs a command', () => {
  expect([...fake.handlers.keys()].filter((name) => /exec|run|command|shell/i.test(name))).toEqual(
    []
  )
})

test.each([undefined, 5, '', 'relative', '../etc', '/zero\0byte', `/${'x'.repeat(4096)}`])(
  'refuses the path %j',
  async (path) => {
    for (const channel of [FILES.list, FILES.read, FILES.create, FILES.remove]) {
      await expect(send(channel, SESSION, path)).rejects.toThrow('invalid path')
    }
    await expect(send(FILES.save, SESSION, { path, text: '', version: null })).rejects.toThrow(
      'invalid path'
    )
  }
)

test('a save needs text and a version', async () => {
  await expect(send(FILES.save, SESSION, null)).rejects.toThrow('invalid')
  await expect(send(FILES.save, SESSION, { path: '/x', text: 'a' })).rejects.toThrow('version')
  await expect(send(FILES.save, SESSION, { path: '/x', text: 5, version: null })).rejects.toThrow(
    'invalid text'
  )
  expect(files.save).not.toHaveBeenCalled()
})

test('a session that is not connected has no files', async () => {
  expect(await send(FILES.read, OTHER_SESSION, '/etc/passwd')).toMatchObject({
    ok: false,
    message: 'Not connected to a server.'
  })
})

test('delete always asks first, and says where and as whom', async () => {
  fake.showMessageBox.mockResolvedValue({ response: 0 })
  expect(await send(FILES.remove, SESSION, '/etc/motd')).toMatchObject({ problem: 'cancelled' })
  expect(files.remove).not.toHaveBeenCalled()
  const question = fake.showMessageBox.mock.calls[0][1]
  expect(question.message).toBe('Delete /etc/motd?')
  expect(question.detail).toContain('“web-1” as the user root')
  expect([question.defaultId, question.cancelId]).toEqual([0, 0])

  fake.showMessageBox.mockResolvedValue({ response: 1 })
  expect(await send(FILES.remove, SESSION, '/etc/motd')).toMatchObject({ ok: true })
  expect(files.remove).toHaveBeenCalledWith('/etc/motd')
})

test('deletes nothing if the user changed while the question was open', async () => {
  fake.showMessageBox.mockImplementation(async () => {
    open = { files: {}, server: 'web-1', user: 'dev' } as unknown as SessionFiles
    return { response: 1 }
  })
  expect(await send(FILES.remove, SESSION, '/etc/motd')).toMatchObject({ ok: false })
  expect(files.remove).not.toHaveBeenCalled()
})

test('typed keys go to the right terminal only', async () => {
  const keys = new Uint8Array([108, 115])
  await send(TERMINAL.write, SESSION, keys)
  await send(TERMINAL.write, OTHER_SESSION, keys)
  expect(terminal.write.mock.calls).toEqual([[keys]])
  await expect(send(TERMINAL.write, SESSION, 'text')).rejects.toThrow('invalid input')
})

test.each([undefined, {}, { cols: 0, rows: 5 }, { cols: 80, rows: 1.5 }, { cols: 80, rows: 1001 }])(
  'refuses the terminal size %j',
  async (size) => {
    await expect(send(TERMINAL.resize, SESSION, size)).rejects.toThrow('invalid size')
  }
)

test('connects with the ID of a saved server, never with an address', async () => {
  await send(CONNECTION.connect, SESSION, 3)
  expect(connection.connect).toHaveBeenCalledWith(fake.window as BrowserWindow, SESSION, 3)
  await expect(send(CONNECTION.connect, SESSION, 'evil.example')).rejects.toThrow('invalid ID')
})

test('saves a good server without extra fields', async () => {
  await send(SERVERS.saveServer, null, { ...server, name: '  Web  ', password: 'x' })
  expect(store.saveServer).toHaveBeenCalledWith(null, server)
})

test.each([
  { name: '   ' },
  { name: 'a\nb' },
  { host: '' },
  { host: 'a b' },
  { host: 'x;id' },
  { port: 0 },
  { port: 65536 },
  { port: '22' },
  { username: 'a b' },
  { username: '' },
  { keyPath: 5 },
  { folderId: 0 }
])('refuses a server with %j', async (wrong) => {
  await expect(send(SERVERS.saveServer, null, { ...server, ...wrong })).rejects.toThrow('invalid')
  expect(store.saveServer).not.toHaveBeenCalled()
})

test('a key file must be chosen by the user in the file dialog', async () => {
  const withKey = { ...server, keyPath: '/home/dev/.ssh/id_ed25519' }
  await expect(send(SERVERS.saveServer, null, withKey)).rejects.toThrow('not chosen by the user')

  fake.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [withKey.keyPath] })
  expect(await send(SERVERS.chooseKeyFile)).toBe(withKey.keyPath)
  await send(SERVERS.saveServer, null, withKey)
  expect(store.saveServer).toHaveBeenCalledTimes(1)
})

test('an old server may keep its key, but not take another one', async () => {
  const keyPath = '/home/dev/.ssh/saved_before'
  store.server.mockReturnValue({ ...server, id: 1, keyPath })
  await send(SERVERS.saveServer, 1, { ...server, keyPath })
  expect(store.saveServer).toHaveBeenCalledTimes(1)
  await expect(send(SERVERS.saveServer, 1, { ...server, keyPath: '/etc/shadow' })).rejects.toThrow(
    'not chosen by the user'
  )
})
