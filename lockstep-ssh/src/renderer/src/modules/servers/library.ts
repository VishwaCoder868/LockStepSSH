import type { SavedServer, ServerFolder, ServerLibrary } from '@contracts/servers'

/** For example "ubuntu@10.0.4.21", and the port only if it is not the usual one. */
export const addressOf = ({ username, host, port }: SavedServer): string =>
  `${username}@${host}${port === 22 ? '' : `:${port}`}`

/** One level of the tree: the folders and servers directly inside `folderId`. */
export function childrenOf(library: ServerLibrary, folderId: number | null): ServerLibrary {
  return {
    folders: library.folders.filter((folder) => folder.parentId === folderId),
    servers: library.servers.filter((server) => server.folderId === folderId)
  }
}

export interface FolderPath {
  folder: ServerFolder
  /** For example "Client › Production". */
  path: string
}

/** All folders in the order of the tree, each with its full path. */
export function folderPaths(library: ServerLibrary, parentId: number | null = null): FolderPath[] {
  return childrenOf(library, parentId).folders.flatMap((folder) => [
    { folder, path: folder.name },
    ...folderPaths(library, folder.id).map((inner) => ({
      ...inner,
      path: `${folder.name} › ${inner.path}`
    }))
  ])
}

/** How many servers are inside this folder, at any depth? */
export function countIn(library: ServerLibrary, folderId: number): number {
  const { folders, servers } = childrenOf(library, folderId)
  return folders.reduce((sum, folder) => sum + countIn(library, folder.id), servers.length)
}

/** Every word must be in the name, the address or the folder path. */
export function searchServers(library: ServerLibrary, search: string): SavedServer[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const paths = new Map(folderPaths(library).map(({ folder, path }) => [folder.id, path]))
  return library.servers.filter((server) => {
    const folder = server.folderId === null ? '' : (paths.get(server.folderId) ?? '')
    const text = `${server.name} ${addressOf(server)} ${folder}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
