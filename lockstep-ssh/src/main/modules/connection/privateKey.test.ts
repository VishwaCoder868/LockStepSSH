import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { utils } from 'ssh2'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { loadPrivateKey } from './privateKey'

// These keys and the passphrase are made only for this test.
const PASSPHRASE = 'only-for-this-test'
let folder: string
const file = (name: string): string => join(folder, name)

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'lockstep-key-'))
  const plain = utils.generateKeyPairSync('ed25519')
  const locked = utils.generateKeyPairSync('ed25519', {
    passphrase: PASSPHRASE,
    cipher: 'aes256-ctr',
    rounds: 1
  })
  writeFileSync(file('plain'), plain.private)
  writeFileSync(file('plain.pub'), plain.public)
  writeFileSync(file('locked'), locked.private)
  writeFileSync(file('notes.txt'), 'this is not a key')
  writeFileSync(file('huge'), Buffer.alloc(64 * 1024 + 1))
})
afterAll(() => rmSync(folder, { recursive: true }))

test('a key without a passphrase opens without a question', async () => {
  const ask = vi.fn()
  expect((await loadPrivateKey(file('plain'), ask)).isPrivateKey()).toBe(true)
  expect(ask).not.toHaveBeenCalled()
})

test('asks again after a wrong passphrase', async () => {
  const ask = vi.fn().mockResolvedValueOnce('wrong').mockResolvedValueOnce(PASSPHRASE)
  expect((await loadPrivateKey(file('locked'), ask)).isPrivateKey()).toBe(true)
  expect(ask.mock.calls).toEqual([[undefined], ['Wrong passphrase. Try again.']])
})

test('stops after three wrong passphrases', async () => {
  const ask = vi.fn().mockResolvedValue('wrong')
  await expect(loadPrivateKey(file('locked'), ask)).rejects.toThrow('wrong passphrase')
  expect(ask).toHaveBeenCalledTimes(3)
})

test('cancel stops at once', async () => {
  const ask = vi.fn().mockResolvedValue(null)
  await expect(loadPrivateKey(file('locked'), ask)).rejects.toThrow('Connection cancelled.')
  expect(ask).toHaveBeenCalledTimes(1)
})

test.each([
  ['plain.pub', 'This is a public key'],
  ['notes.txt', 'not a supported SSH key'],
  ['huge', 'too big'],
  ['missing', 'Cannot read the key file']
])('explains what is wrong with %s', async (name, message) => {
  await expect(loadPrivateKey(file(name), vi.fn())).rejects.toThrow(message)
})
