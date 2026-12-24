import { EventEmitter } from 'events'
import type { BrowserWindow } from 'electron'
import { beforeEach, expect, test, vi } from 'vitest'
import { CONNECTION } from '@contracts/connection'

const mocks = vi.hoisted(() => ({
  connectToServer: vi.fn(),
  openTerminal: vi.fn(),
  showMessageBox: vi.fn(),
  detectors: [] as { start: () => void; stop: () => void; onChange: (user: unknown) => void }[],
  accesses: [] as { options: { client: unknown }; follow: () => void; stop: () => void }[]
}))
vi.mock('electron', () => ({ dialog: { showMessageBox: mocks.showMessageBox } }))
vi.mock('../core/window', () => ({}))
vi.mock('../modules/connection/connectToServer', () => ({
  connectToServer: mocks.connectToServer
}))
vi.mock('../modules/terminal', () => ({ openTerminal: mocks.openTerminal }))
vi.mock('../modules/userTracking', () => ({
  UserDetector: class {
    start = vi.fn()
    stop = vi.fn()
    constructor(_client: unknown, _id: string, onChange: (user: unknown) => void) {
      mocks.detectors.push(Object.assign(this, { onChange }))
    }
  }
}))
vi.mock('./fileAccess', () => ({
  FileAccess: class {
    files = {}
    user = 'dev'
    follow = vi.fn()
    stop = vi.fn()
    unlock = vi.fn()
    constructor(options: { client: unknown }) {
      mocks.accesses.push(Object.assign(this, { options }))
    }
  }
}))

import type { ServerStore } from '../modules/servers'
import { Sessions } from './sessions'

class FakeClient extends EventEmitter {
  end = vi.fn()
  destroy = vi.fn()
}

let clients: FakeClient[]
let sessions: Sessions
const send = vi.fn()
const window = { isDestroyed: () => false, webContents: { send } } as unknown as BrowserWindow
const removeKey = vi.fn()
const servers = [1, 2].map((id) => ({
  id,
  name: `web-${id}`,
  host: `10.0.0.${id}`,
  port: 22,
  username: 'dev',
  keyPath: null,
  folderId: null
}))
const store = {
  server: (id: number) => servers.find((server) => server.id === id) ?? null,
  hostKeys: { remove: removeKey }
} as unknown as ServerStore

beforeEach(() => {
  vi.clearAllMocks()
  clients = []
  mocks.detectors = []
  mocks.accesses = []
  mocks.connectToServer.mockReset().mockImplementation(async () => {
    const client = new FakeClient()
    clients.push(client)
    return client
  })
  mocks.openTerminal.mockReset().mockImplementation(async (_client, events) => ({
    id: 'terminal',
    events
  }))
  sessions = new Sessions(store)
})

test('every tab has its own connection, terminal and files', async () => {
  await sessions.connect(window, 'a', 1)
  await sessions.connect(window, 'b', 2)
  expect(sessions.files('a')?.server).toBe('web-1')
  expect(sessions.files('b')?.server).toBe('web-2')
  expect(sessions.files('a')?.files).not.toBe(sessions.files('b')?.files)
  expect(sessions.terminal('a')).not.toBe(sessions.terminal('b'))
  expect(mocks.accesses.map(({ options }) => options.client)).toEqual(clients)
})

test('a user switch in one tab never reaches another tab', async () => {
  await sessions.connect(window, 'a', 1)
  await sessions.connect(window, 'b', 1) // the same server, twice
  const root = { user: 'root', method: 'sudo', problem: null }
  mocks.detectors[0].onChange(root)
  expect(mocks.accesses[0].follow).toHaveBeenCalledWith(root)
  expect(mocks.accesses[1].follow).not.toHaveBeenCalled()
  expect(send.mock.calls.every(([, id]) => id === 'a')).toBe(true)
})

test('an unknown session has nothing', () => {
  expect(sessions.files('x')).toBeUndefined()
  expect(sessions.terminal('x')).toBeUndefined()
  expect(() => sessions.unlock('x')).not.toThrow()
  expect(() => sessions.disconnect('x')).not.toThrow()
})

test('one ID cannot be used twice', async () => {
  await sessions.connect(window, 'a', 1)
  await expect(sessions.connect(window, 'a', 2)).rejects.toThrow('already open')
})

test('connects only to saved servers', async () => {
  expect(await sessions.connect(window, 'a', 99)).toEqual({
    ok: false,
    message: 'This server is not saved any more.'
  })
  expect(mocks.connectToServer).not.toHaveBeenCalled()
})

test('after an error the same tab can try again', async () => {
  mocks.connectToServer.mockRejectedValueOnce(Object.assign(new Error(), { code: 'ECONNREFUSED' }))
  expect(await sessions.connect(window, 'a', 1)).toMatchObject({ ok: false })
  expect(await sessions.connect(window, 'a', 1)).toMatchObject({ ok: true })
})

test('a lost connection closes everything of that tab, and says so once', async () => {
  await sessions.connect(window, 'a', 1)
  await sessions.connect(window, 'b', 2)
  clients[0].emit('close')
  clients[0].emit('close')
  expect(send.mock.calls).toEqual([
    [CONNECTION.lost, 'a', 'The connection to the server was lost.']
  ])
  expect(sessions.files('a')).toBeUndefined()
  expect(mocks.detectors[0].stop).toHaveBeenCalled()
  expect(mocks.accesses[0].stop).toHaveBeenCalled()
  expect(sessions.files('b')).toBeDefined()
})

test('closing a tab is not reported as a lost connection', async () => {
  await sessions.connect(window, 'a', 1)
  sessions.disconnect('a')
  expect(clients[0].end).toHaveBeenCalled()
  clients[0].emit('close')
  expect(send).not.toHaveBeenCalled()
})

test('cancel while the terminal is opening leaves no connection open', async () => {
  let opened: (terminal: unknown) => void = () => {}
  mocks.openTerminal.mockReturnValue(new Promise((resolve) => (opened = resolve)))
  const result = sessions.connect(window, 'a', 1)
  await vi.waitFor(() => expect(mocks.openTerminal).toHaveBeenCalled())
  sessions.disconnect('a')
  opened({ id: 'terminal' })
  expect(await result).toEqual({ ok: false, message: 'Connection cancelled.' })
  expect(clients[0].destroy).toHaveBeenCalled()
  expect(sessions.files('a')).toBeUndefined()
})

test('if there is no terminal, the connection is closed', async () => {
  mocks.openTerminal.mockRejectedValue(new Error('no terminal'))
  expect(await sessions.connect(window, 'a', 1)).toMatchObject({ ok: false })
  expect(clients[0].destroy).toHaveBeenCalled()
})

test('disconnectAll closes every tab', async () => {
  await sessions.connect(window, 'a', 1)
  await sessions.connect(window, 'b', 2)
  sessions.disconnectAll()
  expect(clients.every((client) => client.end.mock.calls.length === 1)).toBe(true)
})

test('forgets an identity only after a yes', async () => {
  mocks.showMessageBox.mockResolvedValueOnce({ response: 0 })
  await sessions.forgetIdentity(window, 1)
  expect(removeKey).not.toHaveBeenCalled()
  mocks.showMessageBox.mockResolvedValueOnce({ response: 1 })
  await sessions.forgetIdentity(window, 1)
  expect(removeKey).toHaveBeenCalledWith('10.0.0.1:22')
})
