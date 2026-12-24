import type { BrowserWindow } from 'electron'
import { utils } from 'ssh2'
import { beforeEach, expect, test, vi } from 'vitest'

const dialog = vi.hoisted(() => ({ showMessageBox: vi.fn() }))
vi.mock('electron', () => ({ dialog }))

import { addressOf, checkHostKey, forgetHostKey, type HostKeyStore } from './hostKeys'

const parent = {} as BrowserWindow
const ADDRESS = '10.0.0.5:22'
const CANCEL = 0
const TRUST = 1

function newKey(): Buffer {
  const key = utils.parseKey(utils.generateKeyPairSync('ed25519').public)
  if (key instanceof Error) throw key
  return key.getPublicSSH()
}

let saved: Map<string, string>
let store: HostKeyStore
const check = (key: Buffer, signal = new AbortController().signal): Promise<boolean> =>
  checkHostKey(parent, store, ADDRESS, key, signal)

beforeEach(() => {
  dialog.showMessageBox.mockReset()
  saved = new Map()
  store = {
    get: (address) => saved.get(address) ?? null,
    set: (address, value) => void saved.set(address, value),
    remove: (address) => void saved.delete(address)
  }
})

test('IPv6 addresses get brackets', () => {
  expect(addressOf('10.0.0.5', 22)).toBe('10.0.0.5:22')
  expect(addressOf('::1', 2201)).toBe('[::1]:2201')
})

test('asks about an unknown server once, then remembers it', async () => {
  dialog.showMessageBox.mockResolvedValue({ response: TRUST })
  const key = newKey()
  expect(await check(key)).toBe(true)
  expect(await check(key)).toBe(true)
  expect(dialog.showMessageBox).toHaveBeenCalledTimes(1)

  const { detail, defaultId, cancelId } = dialog.showMessageBox.mock.calls[0][1]
  expect(detail).toMatch(/^ssh-ed25519\nSHA256:[A-Za-z0-9+/]{43}\n/)
  // Enter and Escape must never mean "trust".
  expect([defaultId, cancelId]).toEqual([CANCEL, CANCEL])
})

test('remembers nothing if the user says no', async () => {
  dialog.showMessageBox.mockResolvedValue({ response: CANCEL })
  expect(await check(newKey())).toBe(false)
  expect(saved.size).toBe(0)
})

test('does not trust a server if the connection ended during the question', async () => {
  const attempt = new AbortController()
  dialog.showMessageBox.mockImplementation(async () => {
    attempt.abort()
    return { response: TRUST }
  })
  expect(await check(newKey(), attempt.signal)).toBe(false)
  expect(saved.size).toBe(0)
})

test('blocks a changed key without a question, and keeps the old one', async () => {
  dialog.showMessageBox.mockResolvedValue({ response: TRUST })
  await check(newKey())
  const before = saved.get(ADDRESS)
  await expect(check(newKey())).rejects.toThrow('Blocked: the identity of 10.0.0.5:22 has changed')
  expect(dialog.showMessageBox).toHaveBeenCalledTimes(1)
  expect(saved.get(ADDRESS)).toBe(before)
})

test('after "Forget", the new key is a question again, not a block', async () => {
  dialog.showMessageBox.mockResolvedValue({ response: TRUST })
  await check(newKey())

  dialog.showMessageBox.mockResolvedValue({ response: CANCEL })
  await forgetHostKey(parent, store, ADDRESS)
  expect(saved.size).toBe(1)

  dialog.showMessageBox.mockResolvedValue({ response: 1 })
  await forgetHostKey(parent, store, ADDRESS)
  expect(saved.size).toBe(0)
  expect(await check(newKey())).toBe(true)
})
