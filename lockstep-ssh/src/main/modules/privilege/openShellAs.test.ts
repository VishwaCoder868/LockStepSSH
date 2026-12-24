import { EventEmitter } from 'events'
import type { BrowserWindow } from 'electron'
import type { Client } from 'ssh2'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const askSecret = vi.hoisted(() => vi.fn())
vi.mock('../secrets', () => ({ askSecret }))

import { openShellAs } from './openShellAs'
import { END, READY, type UserShell } from './userShell'

const PASSWORD = 'only-for-this-test'

interface FakeServer {
  /** sudo with NOPASSWD, or su as root. */
  noPassword?: boolean
  /** What the server prints before it hangs up, for example an error of sudo. */
  refuses?: string
  /** What `id -un` says after the switch. */
  whoami?: string
  /** Never answers. */
  silent?: boolean
}

class FakeChannel extends EventEmitter {
  readonly written: string[] = []
  closed = false

  constructor(
    readonly command: string,
    private readonly server: FakeServer
  ) {
    super()
    if (!server.silent) setImmediate(() => this.begin())
  }

  private begin(): void {
    if (this.server.refuses !== undefined) return this.hangUp(this.server.refuses)
    if (this.server.noPassword) return this.say(READY)
    if (this.command.includes('sudo -n')) return this.hangUp('sudo: a password is required')
    this.ask()
  }

  private ask(): void {
    // sudo-rs puts our question inside its own text.
    const question = / -p (\S+)/.exec(this.command)?.[1]
    this.say(question ? `[sudo: ${question}] Password: ` : 'Password: ')
  }

  write(text: string): void {
    this.written.push(text)
    setImmediate(() => {
      if (/^\d+ /.test(text)) {
        const answer = `${this.server.whoami ?? 'root'}\n\n0\n`
        this.say(Buffer.from(answer).toString('base64') + END)
      } else if (text === `${PASSWORD}\n`) this.say(READY)
      else if (this.command.includes('sudo')) this.ask()
      else this.hangUp('su: Authentication failure')
    })
  }

  close(): void {
    this.closed = true
  }
  private say(text: string): void {
    this.emit('data', Buffer.from(text))
  }
  private hangUp(text: string): void {
    this.say(text)
    this.emit('close')
  }
}

let channels: FakeChannel[]
let cancel: AbortController

function open(
  method: 'su' | 'sudo',
  server: FakeServer = {},
  target = 'root',
  loginUser = 'dev'
): Promise<UserShell> {
  const client = {
    exec: (command: string, _options: unknown, done: (error: null, channel: unknown) => void) => {
      const channel = new FakeChannel(command, server)
      channels.push(channel)
      done(null, channel)
    }
  }
  return openShellAs({
    client: client as unknown as Client,
    window: {} as BrowserWindow,
    server: 'web-1',
    loginUser,
    target,
    method,
    signal: cancel.signal
  })
}

beforeEach(() => {
  channels = []
  cancel = new AbortController()
  askSecret.mockReset().mockResolvedValue(PASSWORD)
})
afterEach(() => vi.useRealTimers())

test('sudo without a password opens no password window', async () => {
  expect((await open('sudo', { noPassword: true })).user).toBe('root')
  expect(askSecret).not.toHaveBeenCalled()
})

test('sudo asks for the password of the login user', async () => {
  await open('sudo')
  expect(askSecret).toHaveBeenCalledTimes(1)
  expect(askSecret.mock.calls[0][1]).toMatchObject({
    title: 'Files as root',
    target: 'on web-1, with sudo',
    label: 'Password of dev'
  })
})

test('su asks for the password of the other user', async () => {
  await open('su', { whoami: 'developer' }, 'developer')
  expect(askSecret.mock.calls[0][1]).toMatchObject({ label: 'Password of developer' })
})

test('the password is sent once, and is never part of a command', async () => {
  await open('sudo')
  expect(channels.map(({ command }) => command).join()).not.toContain(PASSWORD)
  const sent = channels.flatMap(({ written }) => written)
  expect(sent.filter((text) => text.includes(PASSWORD))).toEqual([`${PASSWORD}\n`])
})

test.each(['su', 'sudo'] as const)('%s: a wrong password can be typed again', async (method) => {
  askSecret.mockResolvedValueOnce('wrong')
  expect((await open(method)).user).toBe('root')
  expect(askSecret.mock.calls.map(([, details]) => details.problem)).toEqual([
    undefined,
    'Wrong password. Try again.'
  ])
})

test('three wrong passwords are the end, and every channel is closed', async () => {
  askSecret.mockResolvedValue('wrong')
  await expect(open('sudo')).rejects.toThrow('Wrong password.')
  expect(askSecret).toHaveBeenCalledTimes(3)
  expect(channels.every(({ closed }) => closed)).toBe(true)
})

test('cancel in the password window gives no access', async () => {
  askSecret.mockResolvedValue(null)
  await expect(open('su')).rejects.toThrow('No password was given.')
  expect(channels).toEqual([])
})

test('never believes the switch: the server must say the right user', async () => {
  await expect(open('sudo', { noPassword: true, whoami: 'dev' })).rejects.toThrow(
    'did not give access as root'
  )
  expect(channels[0].closed).toBe(true)
})

test.each([
  ['dev is not in the sudoers file.', 'dev is not allowed to use sudo for root.'],
  ["I'm sorry dev. I'm afraid I can't do that", 'dev is not allowed to use sudo for root.'],
  ['sh: 1: exec: sudo: not found', 'sudo does not work on this server.']
])('explains the answer %j', async (refuses, message) => {
  await expect(open('sudo', { refuses })).rejects.toThrow(message)
  expect(askSecret).not.toHaveBeenCalled()
})

test.each(['-rf', 'a b', "x'; id; '", '', 'a\nb'])('refuses the user name %j', async (name) => {
  await expect(open('sudo', {}, name)).rejects.toThrow('not supported')
  expect(channels).toEqual([])
})

test('gives up if the server never answers', async () => {
  vi.useFakeTimers()
  const result = expect(open('sudo', { silent: true })).rejects.toThrow('did not answer in time')
  await vi.advanceTimersByTimeAsync(15_000)
  await result
  expect(channels[0].closed).toBe(true)
})

test('cancel from outside closes the channel', async () => {
  const result = expect(open('sudo', { silent: true })).rejects.toThrow('Cancelled.')
  await Promise.resolve()
  cancel.abort()
  await result
  expect(channels[0].closed).toBe(true)
})
