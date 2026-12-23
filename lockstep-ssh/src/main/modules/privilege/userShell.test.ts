import { spawn } from 'child_process'
import type { ClientChannel } from 'ssh2'
import { expect, test } from 'vitest'
import { parseAnswer, READY, SERVER_PROGRAM, UserShell } from './userShell'

const base64 = (text: string): string => Buffer.from(text).toString('base64')

test('splits output, exit code and errors', () => {
  const answer = parseAnswer(base64(`a\nb\n\n1\n${base64('went wrong')}`))
  expect(answer).toEqual({ output: Buffer.from('a\nb\n'), exitCode: 1, errors: 'went wrong' })
})

test('refuses a broken answer', () => {
  expect(() => parseAnswer(base64('nothing useful'))).toThrow('broken answer')
})

// Runs the real server program in a local shell, without a server and without root.
test.skipIf(process.platform === 'win32')('runs commands one after the other', async () => {
  const child = spawn('sh', ['-c', SERVER_PROGRAM])
  await new Promise<void>((resolve) =>
    child.stdout.once('data', (data) => String(data).includes(READY) && resolve())
  )
  const channel = {
    on: (event: string, listener: () => void) =>
      event === 'data' ? child.stdout.on('data', listener) : child.on('close', listener),
    write: (text: string) => child.stdin.write(text),
    close: () => child.kill()
  }
  const shell = new UserShell('me', channel as unknown as ClientChannel)
  const input = Buffer.from(Array.from({ length: 300_000 }, (_, index) => index % 256))

  const [copy, unread, failed, last] = await Promise.all([
    shell.run('base64 -d', input),
    shell.run('echo ignores its input', input),
    shell.run('echo half; echo problem >&2; exit 7'),
    shell.run('printf end')
  ])
  expect(copy.output.equals(input)).toBe(true)
  expect(unread.output.toString()).toBe('ignores its input\n')
  expect(failed).toEqual({ output: Buffer.from('half\n'), exitCode: 7, errors: 'problem' })
  expect(last.output.toString()).toBe('end')

  shell.close()
  await expect(new Promise((resolve) => child.on('close', () => resolve('closed')))).resolves.toBe(
    'closed'
  )
  await expect(shell.run('id')).rejects.toThrow('has ended')
})
