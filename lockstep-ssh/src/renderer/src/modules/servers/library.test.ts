import { expect, test } from 'vitest'
import type { SavedServer, ServerLibrary } from '@contracts/servers'
import { addressOf, countIn, folderPaths, searchServers } from './library'

const server = (id: number, name: string, folderId: number | null): SavedServer => ({
  id,
  name,
  host: `10.0.0.${id}`,
  port: 22,
  username: 'ubuntu',
  keyPath: null,
  folderId
})
const library: ServerLibrary = {
  folders: [
    { id: 1, name: 'Client', parentId: null },
    { id: 2, name: 'Production', parentId: 1 }
  ],
  servers: [server(1, 'web', 2), server(2, 'db', 2), server(3, 'shop', 1), server(4, 'test', null)]
}

test('shows the port only if it is not 22', () => {
  expect(addressOf(server(1, 'web', null))).toBe('ubuntu@10.0.0.1')
  expect(addressOf({ ...server(1, 'web', null), port: 2201 })).toBe('ubuntu@10.0.0.1:2201')
})

test('folder paths follow the tree', () => {
  expect(folderPaths(library).map(({ path }) => path)).toEqual(['Client', 'Client › Production'])
})

test('counts servers at any depth', () => {
  expect(countIn(library, 1)).toBe(3)
})

test('search looks at name, address and folder', () => {
  const names = (search: string): string[] => searchServers(library, search).map((s) => s.name)
  expect(names('production')).toEqual(['web', 'db'])
  expect(names('client WEB')).toEqual(['web'])
  expect(names('10.0.0.4')).toEqual(['test'])
  expect(names('nothing')).toEqual([])
})
