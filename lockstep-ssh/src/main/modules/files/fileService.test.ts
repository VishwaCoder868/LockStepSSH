import { beforeEach, expect, test, vi } from 'vitest'
import type { FileEntry } from '@contracts/files'
import type { FileBackend } from './backend'
import { FileError } from './errors'
import { FileService } from './fileService'

const PATH = '/etc/motd'
let content: Buffer
let backend: { [Key in keyof FileBackend]: ReturnType<typeof vi.fn> }
let files: FileService

beforeEach(() => {
  content = Buffer.from('hello\n')
  backend = {
    home: vi.fn(async () => '/home/dev'),
    list: vi.fn(async () => []),
    read: vi.fn(async () => content),
    write: vi.fn(async (_path: string, data: Buffer) => void (content = data)),
    create: vi.fn(),
    remove: vi.fn()
  }
  files = new FileService(backend as unknown as FileBackend)
})

test('null opens the home folder', async () => {
  expect((await files.list(null)).path).toBe('/home/dev')
})

test('cleans the path', async () => {
  expect((await files.list('/home/dev/../x/')).path).toBe('/home/x')
  expect((await files.list('/../..')).path).toBe('/')
})

test('folders come first, then names', async () => {
  const entry = (name: string, kind: FileEntry['kind']): Partial<FileEntry> => ({ name, kind })
  backend.list.mockResolvedValue([
    entry('b.txt', 'file'),
    entry('zoo', 'folder'),
    entry('a.txt', 'file'),
    entry('app', 'folder')
  ])
  const { entries } = await files.list('/')
  expect(entries.map(({ name }) => name)).toEqual(['app', 'zoo', 'a.txt', 'b.txt'])
})

test('open and save again and again', async () => {
  const opened = await files.open(PATH)
  expect(opened.text).toBe('hello\n')
  const second = await files.save({ path: PATH, text: 'two', version: opened.version })
  await files.save({ path: PATH, text: 'three', version: second })
  expect(content.toString()).toBe('three')
})

test('keeps text exactly, also a BOM and Windows line ends', async () => {
  const text = '\ufeffone\r\ntwo தமிழ் 😀'
  content = Buffer.from(text)
  expect((await files.open(PATH)).text).toBe(text)
})

test('never overwrites the work of someone else', async () => {
  const { version } = await files.open(PATH)
  content = Buffer.from('changed by someone else')
  await expect(files.save({ path: PATH, text: 'mine', version })).rejects.toMatchObject({
    problem: 'changed'
  })
  expect(backend.write).not.toHaveBeenCalled()
})

test('says if the file was deleted, and does not create it again', async () => {
  const { version } = await files.open(PATH)
  backend.read.mockRejectedValue(new FileError('missing', 'Not found'))
  await expect(files.save({ path: PATH, text: 'mine', version })).rejects.toMatchObject({
    problem: 'changed',
    message: 'This file was deleted on the server.'
  })
  expect(backend.write).not.toHaveBeenCalled()
})

test('version null saves without the check, because the user chose it', async () => {
  await files.save({ path: PATH, text: 'mine', version: null })
  expect(backend.read).not.toHaveBeenCalled()
  expect(content.toString()).toBe('mine')
})

test.each([
  ['a zero byte', [104, 0, 105]],
  ['Latin-1 text', [99, 97, 102, 233]]
])('refuses %s, because saving would damage the file', async (_name, bytes) => {
  content = Buffer.from(bytes)
  await expect(files.open(PATH)).rejects.toThrow('not a UTF-8 text file')
})
