import { EventEmitter } from 'events'
import type { Client } from 'ssh2'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { TerminalUser } from '@contracts/userTracking'
import { UserDetector } from './detector'
import { recordings } from './recordings'

// detector.test.ts checks the decisions. This file checks the loop around them.

const LABELS = 'parent 1\n'
const answer = (list: string, labels = ''): string => `${labels}\x1d${list}\x1e`

class FakeChannel extends EventEmitter {
  writable = true
  write = vi.fn()
  end = vi.fn()
  setEncoding = vi.fn()
  stderr = { resume: vi.fn() }
}

let channel: FakeChannel
let changes: TerminalUser[]
let detector: UserDetector

const switched = recordings.find(({ user, method }) => user === 'root' && method === 'sudo')!
const labelOf = (pid: number): string => `${LABELS}/proc/${pid}/environ\n`

beforeEach(() => {
  vi.useFakeTimers()
  channel = new FakeChannel()
  changes = []
  const client = {
    exec: (_command: string, done: (error: null, channel: unknown) => void) => done(null, channel)
  }
  detector = new UserDetector(client as unknown as Client, 'id', (user) => changes.push(user))
  detector.start()
})
afterEach(() => vi.useRealTimers())

test('finds the terminal first, then only looks, and reports a change once', () => {
  expect(channel.write).toHaveBeenLastCalledWith('find\n')
  channel.emit('data', answer(switched.ps, labelOf(switched.loginShellPid)))
  expect(changes).toEqual([{ user: 'root', method: 'sudo', problem: null }])

  vi.advanceTimersByTime(1500)
  expect(channel.write).toHaveBeenLastCalledWith('look\n')
  channel.emit('data', answer(switched.ps))
  expect(changes).toHaveLength(1)
})

test('waits until the whole answer is there', () => {
  const whole = answer(switched.ps, labelOf(switched.loginShellPid))
  channel.emit('data', whole.slice(0, 40))
  expect(changes).toEqual([])
  channel.emit('data', whole.slice(40))
  expect(changes).toHaveLength(1)
})

test('never asks a slow server twice', () => {
  vi.advanceTimersByTime(60_000)
  expect(channel.write).toHaveBeenCalledTimes(1)
})

test('gives up if the terminal is not there', () => {
  for (let round = 0; round < 5; round++) {
    expect(changes).toEqual([])
    channel.emit('data', answer('', LABELS))
    vi.advanceTimersByTime(1500)
  }
  expect(changes).toEqual([
    { user: null, method: null, problem: expect.stringContaining('was not found') }
  ])
  expect(channel.end).toHaveBeenCalled()
})

test('if the server stops answering, the user is unknown', () => {
  channel.emit('data', answer(switched.ps, labelOf(switched.loginShellPid)))
  channel.emit('close')
  expect(changes.at(-1)).toMatchObject({ user: null, method: null })
})

test('after stop() it is silent', () => {
  detector.stop()
  channel.emit('data', answer(switched.ps, labelOf(switched.loginShellPid)))
  channel.emit('close')
  vi.advanceTimersByTime(60_000)
  expect(changes).toEqual([])
  expect(channel.write).toHaveBeenCalledTimes(1)
})
