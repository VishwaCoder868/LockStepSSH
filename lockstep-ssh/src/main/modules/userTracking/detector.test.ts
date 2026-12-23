import { describe, expect, test } from 'vitest'
import { findActiveShell, switchMethod } from './activeShell'
import { findLoginShell } from './detector'
import { parseProcesses, type Process } from './processes'
import { recordings } from './recordings'
import { frontProcesses, isShell, newTerminalOf } from './decisions'

const program = (values: Partial<Process>): Process => ({
  pid: 1,
  parentPid: 0,
  group: 1,
  frontGroup: 1,
  tty: 'pts/0',
  user: 'nopass',
  name: 'bash',
  ...values
})

// You are in bash on pts/0 and run nano. Someone else is on pts/5.
const bash = program({ pid: 10, group: 10, frontGroup: 20 })
const nano = program({ pid: 20, parentPid: 10, group: 20, frontGroup: 20, name: 'nano' })
const stranger = program({ pid: 30, group: 30, frontGroup: 30, tty: 'pts/5', user: 'other' })

describe('frontProcesses', () => {
  test('finds nano, not the bash behind it', () => {
    expect(frontProcesses('pts/0', [bash, nano, stranger])).toEqual([nano])
  })
  test('ignores other terminals', () => {
    expect(frontProcesses('pts/5', [bash, nano, stranger])).toEqual([stranger])
  })
  test('returns an empty list if nothing matches', () => {
    expect(frontProcesses('pts/9', [bash, nano, stranger])).toEqual([])
  })
})

describe('isShell', () => {
  test.each(['bash', 'sh', 'dash', 'zsh', 'fish'])('%s is a shell', (name) => {
    expect(isShell(program({ name }))).toBe(true)
  })
  test.each(['ls', 'nano', 'sudo', 'su', 'sshd', 'bashtop'])('%s is not a shell', (name) => {
    expect(isShell(program({ name }))).toBe(false)
  })
})

describe('newTerminalOf', () => {
  const sudo = program({ pid: 40, tty: 'pts/0', user: 'root', name: 'sudo' })
  const helper = program({ pid: 41, parentPid: 40, tty: 'pts/1', user: 'root', name: 'sudo' })
  const rootShell = program({ pid: 42, parentPid: 41, tty: 'pts/1', user: 'root' })

  test('finds the new terminal', () => {
    expect(newTerminalOf(sudo, [stranger, sudo, helper, rootShell])).toBe('pts/1')
  })
  test('is null while sudo waits for a password', () => {
    expect(newTerminalOf(sudo, [stranger, sudo])).toBeNull()
  })
  test('is null if the command stays on the same terminal', () => {
    expect(newTerminalOf(sudo, [sudo, { ...rootShell, parentPid: 40, tty: 'pts/0' }])).toBeNull()
  })
  test('skips programs without a terminal', () => {
    const background = program({ pid: 43, parentPid: 40, tty: '?', name: 'sleep' })
    expect(newTerminalOf(sudo, [sudo, background, helper])).toBe('pts/1')
  })
})

describe('all together, with real recordings', () => {
  test.each(recordings)('$name', ({ ps, loginShellPid, user, method }) => {
    const processes = parseProcesses(ps)
    const loginShell = processes.find((process) => process.pid === loginShellPid)!
    const shell = findActiveShell(loginShell, processes)
    expect(shell?.user ?? null).toBe(user)
    if (shell) expect(switchMethod(shell, loginShell, processes)).toBe(method)
  })
})

describe('findLoginShell (already complete)', () => {
  const sshd = program({ pid: 5, tty: '?', name: 'sshd' })
  const shell = program({ pid: 10, parentPid: 5 })
  const child = program({ pid: 20, parentPid: 10, name: 'nano' })
  const all = [sshd, child, shell]

  test('by label, even if programs started by the shell carry it too', () => {
    expect(findLoginShell('parent 5\n/proc/20/environ\n/proc/10/environ\n', all)).toBe(shell)
  })
  test('by parent, if the server refused the label', () => {
    expect(findLoginShell('parent 5\n', all)).toBe(shell)
  })
  test('null if there is no terminal', () => {
    expect(findLoginShell('parent 5\n', [sshd])).toBeNull()
  })
})
