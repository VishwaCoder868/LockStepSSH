import type { AddressInfo } from 'net'
import { Server, utils, type AuthContext, type Connection, type ParsedKey } from 'ssh2'
import { afterEach, expect, test, vi } from 'vitest'
import { describeError } from './errors'
import { openConnection, type ConnectionOptions } from './openConnection'

// A real SSH server inside this test. It listens only on this computer.
const hostKey = utils.generateKeyPairSync('ed25519').private
const PASSWORD = 'only-for-this-test'
let server: Server | undefined

interface Started {
  steps: string[]
  connections: Connection[]
  options: ConnectionOptions
}

/** Starts a server that allows one login method, and writes down what the client does. */
async function start(
  method: 'password' | 'publickey',
  accept: (login: AuthContext) => boolean
): Promise<Started> {
  const steps: string[] = []
  const connections: Connection[] = []
  server = new Server({ hostKeys: [hostKey] }, (connection) => {
    connections.push(connection)
    connection.on('error', () => {})
    connection.on('authentication', (login) => {
      steps.push(`login: ${login.method}`)
      if (login.method === method && accept(login)) login.accept()
      else login.reject([method])
    })
  })
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  const options: ConnectionOptions = {
    host: '127.0.0.1',
    port: (server.address() as AddressInfo).port,
    username: 'dev',
    signal: new AbortController().signal,
    checkHostKey: vi.fn(async () => {
      steps.push('check identity')
      return true
    }),
    askPassword: vi.fn(async () => {
      steps.push('ask password')
      return PASSWORD
    })
  }
  return { steps, options, connections }
}

const rightPassword = (login: AuthContext): boolean =>
  login.method === 'password' && login.password === PASSWORD

afterEach(() => {
  server?.close()
  server = undefined
})

test('checks the identity before it asks for the password', async () => {
  const { steps, options } = await start('password', rightPassword)
  const client = await openConnection(options)
  client.destroy()
  expect(steps).toEqual(['check identity', 'login: none', 'ask password', 'login: password'])
})

test('sends no login at all to a server that is not trusted', async () => {
  const { steps, options } = await start('password', rightPassword)
  const untrusted = openConnection({ ...options, checkHostKey: async () => false })
  await expect(untrusted).rejects.toThrow('Connection cancelled.')
  expect(options.askPassword).not.toHaveBeenCalled()
  expect(steps).toEqual([])
})

test('gives three tries for the password', async () => {
  const { options } = await start('password', () => false)
  const askPassword = vi.fn<ConnectionOptions['askPassword']>(async () => 'wrong')
  await expect(openConnection({ ...options, askPassword })).rejects.toThrow(
    'Login failed: wrong username or password.'
  )
  expect(askPassword.mock.calls.map(([problem]) => problem)).toEqual([
    undefined,
    'Wrong username or password. Try again.',
    'Wrong username or password. Try again.'
  ])
})

test('cancel in the password window ends the connection', async () => {
  const { options } = await start('password', rightPassword)
  const cancelled = openConnection({ ...options, askPassword: async () => null })
  await expect(cancelled).rejects.toThrow('Connection cancelled.')
})

test('cancel closes a password window that is still open', async () => {
  const { options } = await start('password', rightPassword)
  const cancel = new AbortController()
  let popup: AbortSignal | undefined
  const askPassword = (_problem: string | undefined, signal: AbortSignal): Promise<null> => {
    popup = signal
    setImmediate(() => cancel.abort())
    return new Promise(() => {}) // the user does nothing
  }
  const opening = openConnection({ ...options, signal: cancel.signal, askPassword })
  await expect(opening).rejects.toThrow('Connection cancelled.')
  expect(popup?.aborted).toBe(true)
})

test('closes the password window if the server hangs up', async () => {
  const { options, connections } = await start('password', rightPassword)
  let popup: AbortSignal | undefined
  const askPassword = (_problem: string | undefined, signal: AbortSignal): Promise<null> => {
    popup = signal
    setImmediate(() => connections[0].end())
    return new Promise(() => {})
  }
  await expect(openConnection({ ...options, askPassword })).rejects.toThrow()
  expect(popup?.aborted).toBe(true)
})

test('logs in with a key and never asks for a password', async () => {
  const privateKey = utils.parseKey(utils.generateKeyPairSync('ed25519').private) as ParsedKey
  const { options } = await start('publickey', () => true)
  const client = await openConnection({ ...options, privateKey })
  client.destroy()
  expect(options.askPassword).not.toHaveBeenCalled()
})

test('says if the key is not accepted, or not allowed', async () => {
  const privateKey = utils.parseKey(utils.generateKeyPairSync('ed25519').private) as ParsedKey
  const refusing = await start('publickey', () => false)
  await expect(openConnection({ ...refusing.options, privateKey })).rejects.toThrow(
    'did not accept this key'
  )
  server?.close()
  const onlyPassword = await start('password', rightPassword)
  await expect(openConnection({ ...onlyPassword.options, privateKey })).rejects.toThrow(
    'does not allow login with a key'
  )
})

test('says it simply if nothing listens there', async () => {
  const { options } = await start('password', rightPassword)
  await new Promise((resolve) => server!.close(resolve))
  const error = await openConnection(options).catch((reason) => reason)
  expect(describeError(error)).toContain('The server refused the connection.')
})

test.each([
  ['ENOTFOUND', 'Server name not found'],
  ['ETIMEDOUT', 'did not answer'],
  ['ECONNRESET', 'connection was lost'],
  ['SOMETHING', 'Connection failed: details']
])('describes %s', (code, text) => {
  expect(describeError(Object.assign(new Error('details'), { code }))).toContain(text)
})
