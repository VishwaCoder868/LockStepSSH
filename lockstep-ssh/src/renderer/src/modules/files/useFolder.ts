import { useCallback, useEffect, useRef, useState } from 'react'
import type { Folder } from '@contracts/files'
import { useSession } from '@/lib/session'

interface FolderState {
  folder: Folder | null
  /** The first folder we saw. The server puts us there after the login. */
  home: string
  error: string
  setError: (message: string) => void
  canGoBack: boolean
  canGoForward: boolean
  go: (path: string | null) => Promise<void>
  back: () => Promise<void>
  forward: () => Promise<void>
  refresh: () => Promise<void>
}

/**
 * The folder on the screen, starting at `startPath` (null: the home folder), with a history
 * for Back and Forward.
 */
export function useFolder(startPath: string | null): FolderState {
  const session = useSession()
  const [folder, setFolder] = useState<Folder | null>(null)
  const [home, setHome] = useState('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState<{ paths: string[]; index: number }>({
    paths: [],
    index: -1
  })
  const latest = useRef(0)
  const start = useRef(startPath)

  /** Returns the folder's clean path, or null if it did not open. */
  const load = useCallback(
    async (path: string | null): Promise<string | null> => {
      // If the user clicks quickly, only the last answer counts.
      const request = ++latest.current
      const result = await window.lockstep.files.list(session, path)
      if (request !== latest.current) return null
      if (!result.ok) {
        setError(result.message) // stay in the folder we were in
        return null
      }
      setFolder(result.value)
      setError('')
      if (path === null) setHome(result.value.path)
      return result.value.path
    },
    [session]
  )

  const go = useCallback(
    async (path: string | null): Promise<void> => {
      const opened = await load(path)
      if (opened === null) return
      setHistory(({ paths, index }) =>
        paths[index] === opened
          ? { paths, index }
          : { paths: [...paths.slice(0, index + 1), opened], index: index + 1 }
      )
    },
    [load]
  )

  async function step(by: 1 | -1): Promise<void> {
    const index = history.index + by
    const path = history.paths[index]
    if (path && (await load(path)) !== null) setHistory({ ...history, index })
  }

  useEffect(() => {
    async function begin(): Promise<void> {
      await go(null) // always first, because the path bar needs to know the home folder
      if (start.current) await go(start.current)
    }
    begin()
  }, [go])

  return {
    folder,
    home,
    error,
    setError,
    canGoBack: history.index > 0,
    canGoForward: history.index < history.paths.length - 1,
    go,
    back: () => step(-1),
    forward: () => step(1),
    refresh: async () => void (folder && (await load(folder.path)))
  }
}
