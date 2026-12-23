import { beforeEach, expect, test } from 'vitest'
import type { ServerDetails } from '@contracts/servers'
import { ServerStore } from './serverStore'

const web: ServerDetails = {
  name: 'web',
  host: '10.0.4.21',
  port: 22,
  username: 'ubuntu',
  keyPath: null,
  folderId: null
}
let store: ServerStore
beforeEach(() => {
  store = new ServerStore(':memory:')
})

test('saves, changes and removes a server', () => {
  const id = store.saveServer(null, web)
  expect(store.server(id)).toEqual({ id, ...web })
  store.saveServer(id, { ...web, name: 'web-02' })
  expect(store.load().servers).toEqual([{ id, ...web, name: 'web-02' }])
  store.removeServer(id)
  expect(store.server(id)).toBeNull()
})

test('sorts by name, without a difference between big and small letters', () => {
  for (const name of ['beta', 'Alpha', 'gamma']) store.saveServer(null, { ...web, name })
  expect(store.load().servers.map((server) => server.name)).toEqual(['Alpha', 'beta', 'gamma'])
})

test('removing a folder keeps its servers and folders, one level up', () => {
  const client = store.saveFolder(null, { name: 'Client', parentId: null })
  const production = store.saveFolder(null, { name: 'Production', parentId: client })
  const europe = store.saveFolder(null, { name: 'Europe', parentId: production })
  const id = store.saveServer(null, { ...web, folderId: production })
  store.removeFolder(production)
  expect(store.server(id)?.folderId).toBe(client)
  expect(store.load().folders).toEqual([
    { id: client, name: 'Client', parentId: null },
    { id: europe, name: 'Europe', parentId: client }
  ])
})

test('refuses a folder that does not exist', () => {
  expect(() => store.saveServer(null, { ...web, folderId: 99 })).toThrow()
})

test('remembers and forgets the identity of a server', () => {
  expect(store.hostKeys.get('10.0.4.21:22')).toBeNull()
  store.hostKeys.set('10.0.4.21:22', 'SHA256:abc')
  expect(store.hostKeys.get('10.0.4.21:22')).toBe('SHA256:abc')
  store.hostKeys.remove('10.0.4.21:22')
  expect(store.hostKeys.get('10.0.4.21:22')).toBeNull()
})
