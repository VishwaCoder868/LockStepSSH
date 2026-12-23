import { useCallback, useEffect, useState } from 'react'
import type { FolderDetails, ServerDetails, ServerLibrary } from '@contracts/servers'

interface LibraryState {
  library: ServerLibrary
  /** False until the saved servers are read. */
  ready: boolean
  /** Each action returns when the list on the screen is new. Use id null for a new item. */
  saveServer: (id: number | null, details: ServerDetails) => Promise<number>
  removeServer: (id: number) => Promise<void>
  saveFolder: (id: number | null, details: FolderDetails) => Promise<number>
  removeFolder: (id: number) => Promise<void>
}

/** The saved servers and folders. The backend keeps them in a database. */
export function useLibrary(): LibraryState {
  const [library, setLibrary] = useState<ServerLibrary | null>(null)

  const reload = useCallback(async () => setLibrary(await window.lockstep.servers.load()), [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state is set after the answer
    reload()
  }, [reload])

  async function andReload<T>(change: Promise<T>): Promise<T> {
    const result = await change
    await reload()
    return result
  }

  const { saveServer, removeServer, saveFolder, removeFolder } = window.lockstep.servers
  return {
    library: library ?? { folders: [], servers: [] },
    ready: library !== null,
    saveServer: (id, details) => andReload(saveServer(id, details)),
    removeServer: (id) => andReload(removeServer(id)),
    saveFolder: (id, details) => andReload(saveFolder(id, details)),
    removeFolder: (id) => andReload(removeFolder(id))
  }
}
