import { EventEmitter } from 'events'
import type { Client, ClientChannel } from 'ssh2'
import { expect, test, vi } from 'vitest'
import { openTerminal } from './terminalSession'

const KB = 1024
const SIZE = { cols: 100, rows: 30 }

class FakeChannel extends EventEmitter {
  writable = true
  paused = false
  write = vi.fn()
  setWindow = vi.fn()
  pause = (): void => void (this.paused = true)
  resume = (): void => void (this.paused = false)
  isPaused = (): boolean => this.paused
}

type ShellCallback = (error: Error | undefined, channel: ClientChannel) => void

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- the mocks have long types
async function open(refusesLabel = false) {
  const channel = new FakeChannel()
  const shell = vi.fn((_window: unknown, options: { env?: object }, done: ShellCallback) =>
    done(
      refusesLabel && options.env ? new Error('no') : undefined,
      channel as unknown as ClientChannel
    )
  )
  const onData = vi.fn()
  const onClose = vi.fn()
  const session = await openTerminal({ shell } as unknown as Client, { onData, onClose })
  return { channel, shell, onData, onClose, session }
}

test('the shell carries the ID that the detector looks for', async () => {
  const { shell, session } = await open()
  expect(shell.mock.calls[0][1]).toEqual({ env: { LC_LOCKSTEP_ID: session.id } })
})

test('opens the shell without the ID if the server refuses it', async () => {
  const { shell } = await open(true)
  expect(shell.mock.calls.map(([, options]) => Object.keys(options))).toEqual([['env'], []])
})

test('says it simply if there is no terminal', async () => {
  const shell = (): never => {
    throw new Error('Not connected')
  }
  const events = { onData: vi.fn(), onClose: vi.fn() }
  await expect(openTerminal({ shell } as unknown as Client, events)).rejects.toThrow(
    'the server did not open a terminal'
  )
})

test('a second start does not send everything twice', async () => {
  const { channel, onData, session } = await open()
  session.start(SIZE)
  session.start(SIZE)
  channel.emit('data', Buffer.from('hello'))
  expect(onData).toHaveBeenCalledTimes(1)
  expect(channel.setWindow).toHaveBeenLastCalledWith(30, 100, 0, 0)
})

test('pauses a server that is faster than the screen', async () => {
  const { channel, session } = await open()
  session.start(SIZE)
  channel.emit('data', Buffer.alloc(512 * KB))
  expect(channel.paused).toBe(false)
  channel.emit('data', Buffer.alloc(1))
  expect(channel.paused).toBe(true)

  session.shown(384 * KB) // 128 KB + 1 byte are left
  expect(channel.paused).toBe(true)
  session.shown(2)
  expect(channel.paused).toBe(false)
})

test('a wrong count from the UI cannot break the limit', async () => {
  const { channel, session } = await open()
  session.start(SIZE)
  session.shown(100_000 * KB)
  channel.emit('data', Buffer.alloc(513 * KB))
  expect(channel.paused).toBe(true)
})

test('knows `exit` from a broken connection', async () => {
  const normal = await open()
  normal.channel.emit('exit')
  normal.channel.emit('close')
  expect(normal.onClose).toHaveBeenCalledWith(true)

  const broken = await open()
  broken.channel.emit('close')
  expect(broken.onClose).toHaveBeenCalledWith(false)
})

test('typing after the end does nothing', async () => {
  const { channel, session } = await open()
  channel.writable = false
  session.write(new Uint8Array([97]))
  session.resize(SIZE)
  expect(channel.write).not.toHaveBeenCalled()
  expect(channel.setWindow).not.toHaveBeenCalled()
})
