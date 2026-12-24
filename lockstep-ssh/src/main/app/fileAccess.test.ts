import type { BrowserWindow } from 'electron'
import type { Client } from 'ssh2'
import { beforeEach, expect, test, vi } from 'vitest'
import type { FileUser } from '@contracts/privilege'

const openShellAs = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({}))
vi.mock('../core/window', () => ({}))
vi.mock('../modules/privilege', () => ({ openShellAs }))

import { FileAccess } from './fileAccess'

/** One switch that waits for su or sudo. The test decides what happens. */
interface Attempt {
  target: string
  signal: AbortSignal
  succeed(): Promise<{ close: ReturnType<typeof vi.fn>; end: () => void }>
  fail(message: string): Promise<void>
}

let attempts: Attempt[]
let reports: FileUser[]
let access: FileAccess
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const to = (user: string | null, method: 'su' | 'sudo' | null = 'sudo'): void =>
  access.follow({ user, method, problem: null })
const home = (): void => to('dev', null)

beforeEach(() => {
  attempts = []
  reports = []
  openShellAs.mockReset().mockImplementation(
    ({ target, signal }) =>
      new Promise((resolve, reject) => {
        attempts.push({
          target,
          signal,
          succeed: async () => {
            let end = (): void => {}
            const shell = { close: vi.fn(), onClose: (listener: () => void) => (end = listener) }
            resolve(shell)
            await settle()
            return { close: shell.close, end: () => end() }
          },
          fail: async (message) => {
            reject(new Error(message))
            await settle()
          }
        })
      })
  )
  access = new FileAccess({
    client: {} as Client,
    window: {} as BrowserWindow,
    server: 'web-1',
    loginUser: 'dev',
    onChange: (user) => reports.push(user)
  })
})

test('the files switch only after su or sudo said yes', async () => {
  const before = access.files
  to('root')
  expect(access.user).toBe('dev')
  expect(access.files).toBe(before)
  expect(reports.at(-1)).toEqual({ user: 'dev', wanted: 'root', opening: true, problem: '' })

  await attempts[0].succeed()
  expect(access.user).toBe('root')
  expect(access.files).not.toBe(before)
  expect(reports.at(-1)).toEqual({ user: 'root', wanted: null, opening: false, problem: '' })
})

test('`exit` takes the access away at once', async () => {
  const before = access.files
  to('root')
  const shell = await attempts[0].succeed()
  home()
  expect(access.user).toBe('dev')
  expect(access.files).toBe(before)
  expect(shell.close).toHaveBeenCalled()
  expect(reports.at(-1)).toEqual({ user: 'dev', wanted: null, opening: false, problem: '' })
})

test('an unknown user is never root', async () => {
  to('root')
  await attempts[0].succeed()
  to(null, null)
  expect(access.user).toBe('dev')
})

test('access that comes too late is closed, not used', async () => {
  to('root')
  home()
  expect(attempts[0].signal.aborted).toBe(true)
  const shell = await attempts[0].succeed()
  expect(shell.close).toHaveBeenCalled()
  expect(access.user).toBe('dev')
})

test('a late answer cannot replace a newer switch', async () => {
  to('root')
  to('developer', 'su')
  await attempts[1].succeed()
  await attempts[0].succeed()
  expect(access.user).toBe('developer')
})

test('the same news again starts nothing', () => {
  to('root')
  to('root')
  home()
  home()
  expect(attempts).toHaveLength(1)
  expect(reports).toHaveLength(2)
})

test('after a wrong password the files stay, and unlock tries again', async () => {
  to('root')
  access.unlock() // still running: does nothing
  await attempts[0].fail('Wrong password.')
  expect(reports.at(-1)).toEqual({
    user: 'dev',
    wanted: 'root',
    opening: false,
    problem: 'Wrong password.'
  })

  access.unlock()
  expect(attempts).toHaveLength(2)
  await attempts[1].succeed()
  expect(access.user).toBe('root')
  access.unlock() // already open: does nothing
  expect(attempts).toHaveLength(2)
})

test('unlock does nothing if nobody switched', () => {
  access.unlock()
  expect(attempts).toEqual([])
})

test('if the hidden shell ends, the files go back to the login user', async () => {
  to('root')
  const shell = await attempts[0].succeed()
  shell.end()
  expect(access.user).toBe('dev')
  expect(reports.at(-1)).toMatchObject({ wanted: 'root', problem: 'The access as root has ended.' })
})

test('stop closes the hidden shell without a report', async () => {
  to('root')
  const shell = await attempts[0].succeed()
  const count = reports.length
  access.stop()
  shell.end()
  expect(shell.close).toHaveBeenCalled()
  expect(reports).toHaveLength(count)
})
