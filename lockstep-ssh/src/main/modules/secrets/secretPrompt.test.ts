import { EventEmitter } from 'events'
import type { BrowserWindow } from 'electron'
import { beforeEach, expect, test, vi } from 'vitest'
import { SECRET_IPC } from '@contracts/secrets'

const fake = vi.hoisted(() => ({ windows: [] as unknown[], loads: true }))

vi.mock('../../core/window', () => ({
  pageUrl: (page: string) => `file:///app/${page}`,
  isPage: (url: string, page: string) => url === `file:///app/${page}`
}))
vi.mock('electron', () => ({
  BrowserWindow: class {
    constructor(options: unknown) {
      return new FakeWindow(options)
    }
  }
}))

type Handler = (event: unknown, value?: unknown) => unknown

class FakeWindow extends EventEmitter {
  readonly handlers = new Map<string, Handler>()
  readonly webContents = {
    ipc: { handle: (channel: string, run: Handler) => this.handlers.set(channel, run) }
  }
  destroyed = false

  constructor(readonly options: unknown) {
    super()
    fake.windows.push(this)
  }
  isDestroyed(): boolean {
    return this.destroyed
  }
  destroy(): void {
    this.destroyed = true
    this.emit('closed')
  }
  readonly show = vi.fn()
  loadURL(): Promise<void> {
    return fake.loads ? Promise.resolve() : Promise.reject(new Error('no page'))
  }
  /** What the page in this window does. */
  send(channel: string, value?: unknown, url = 'file:///app/secret.html', parent = null): unknown {
    return this.handlers.get(channel)!({ senderFrame: { url, parent } }, value)
  }
}

import { askSecret } from './secretPrompt'

const parent = { isDestroyed: () => false } as BrowserWindow
const details = { title: 'SSH password', target: 'dev@web-1', label: 'Password' }

function ask(signal = new AbortController().signal): {
  answer: Promise<string | null>
  window: FakeWindow
} {
  const answer = askSecret(parent, details, signal)
  return { answer, window: fake.windows.at(-1) as FakeWindow }
}

beforeEach(() => {
  fake.windows = []
  fake.loads = true
})

test('gives the typed text to the caller, and closes the window', async () => {
  const { answer, window } = ask()
  expect(window.send(SECRET_IPC.details)).toEqual(details)
  window.send(SECRET_IPC.submit, 'typed')
  expect(await answer).toBe('typed')
  expect(window.destroyed).toBe(true)
})

test('the window is closed off from everything else', () => {
  expect(ask().window.options).toMatchObject({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      partition: 'secret-prompt'
    }
  })
})

test('cancel, or closing the window, gives null', async () => {
  const cancelled = ask()
  cancelled.window.send(SECRET_IPC.cancel)
  expect(await cancelled.answer).toBeNull()

  const closed = ask()
  closed.window.destroy()
  expect(await closed.answer).toBeNull()
})

test('abort wins over text that was just typed', async () => {
  const cancel = new AbortController()
  const { answer, window } = ask(cancel.signal)
  window.send(SECRET_IPC.submit, 'typed')
  cancel.abort()
  expect(await answer).toBeNull()
})

test('opens no window if it is already cancelled', async () => {
  expect(await askSecret(parent, details, AbortSignal.abort())).toBeNull()
  expect(fake.windows).toEqual([])
})

test('listens only to its own page', () => {
  const { window } = ask()
  for (const url of ['file:///app/index.html', 'https://example.com/']) {
    expect(() => window.send(SECRET_IPC.submit, 'x', url)).toThrow('unknown sender')
  }
  expect(() =>
    window.send(SECRET_IPC.submit, 'x', 'file:///app/secret.html', {} as unknown as null)
  ).toThrow('unknown sender')
})

test('refuses values that cannot be a password, without repeating them', () => {
  const { window } = ask()
  for (const value of ['', 'x'.repeat(1025), 5, null]) {
    expect(() => window.send(SECRET_IPC.submit, value)).toThrow(/^Message blocked: invalid value$/)
  }
})

test('does not wait forever if the page cannot load', async () => {
  fake.loads = false
  expect(await ask().answer).toBeNull()
})
