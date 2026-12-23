import { execFileSync } from 'child_process'
import { expect, test } from 'vitest'
import { quote } from '../../core/quote'
import { parseList } from './shellBackend'

test('reads the answer of find, also with strange names', () => {
  const output = Buffer.from(
    'd\td\t4096\t1700000000.5\troot\tdrwxr-xr-x\tfolder\0' +
      'l\tf\t7\t1700000000.5\troot\tlrwxrwxrwx\tlink to file\0' +
      'l\tN\t7\t1700000000.5\troot\tlrwxrwxrwx\tbroken\0' +
      'f\tf\t12\t1700000000.5\tdev\t-rw-------\twith\ttab and\nline\0'
  )
  expect(parseList(output)).toEqual([
    {
      name: 'folder',
      kind: 'folder',
      isLink: false,
      size: 4096,
      permissions: 'drwxr-xr-x',
      owner: 'root',
      modified: 1700000000
    },
    expect.objectContaining({ name: 'link to file', kind: 'file', isLink: true }),
    expect.objectContaining({ name: 'broken', kind: 'other', isLink: true }),
    expect.objectContaining({ name: 'with\ttab and\nline', kind: 'file', owner: 'dev' })
  ])
})

test('an empty folder is an empty list', () => {
  expect(parseList(Buffer.alloc(0))).toEqual([])
})

// Windows has no `sh`. The quoting is for the Linux server, so one test on Linux is enough.
test
  .skipIf(process.platform === 'win32')
  .each([
    'plain',
    'two words',
    "it's",
    '$(id) `id` $HOME',
    '-rf',
    "'; rm -rf x; '",
    'back\\slash',
    'line\nline',
    'தமிழ்'
  ])('quote keeps %j as one harmless word', (text) => {
  expect(execFileSync('sh', ['-c', `printf %s ${quote(text)}`], { encoding: 'utf8' })).toBe(text)
})
