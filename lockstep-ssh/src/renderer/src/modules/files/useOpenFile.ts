import { useCallback, useEffect, useRef, useState } from 'react'
import type { OpenedFile } from '@contracts/files'
import { confirm } from '@/lib/confirm'
import { useSession } from '@/lib/session'

export interface OpenFile {
  file: OpenedFile | null
  /** Changes with every opened file. Use it as the editor's `key`. */
  openCount: number
  /** Why the last file could not be opened. */
  problem: string
  clearProblem: () => void
  open: (path: string) => Promise<void>
  /** Closes the file, but asks first if there is unsaved text. */
  close: () => Promise<void>
  /** Closes the file without a question. */
  reset: () => void
  /** Call this after a file was deleted on the server. */
  deleted: (path: string) => void
  setUnsaved: (unsaved: boolean) => void
  hasUnsaved: () => boolean
  /** True if there is no unsaved text, or the user agrees to lose it. */
  mayDiscard: () => Promise<boolean>
}

/** Remembers which file is open, and protects unsaved text. */
export function useOpenFile(): OpenFile {
  const session = useSession()
  const [file, setFile] = useState<OpenedFile | null>(null)
  const [openCount, setOpenCount] = useState(0)
  const [problem, setProblem] = useState('')
  const unsaved = useRef(false)

  useEffect(() => {
    // The backend then asks the user before the window closes.
    const warn = (event: BeforeUnloadEvent): void => {
      if (unsaved.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const setUnsaved = useCallback((value: boolean) => {
    unsaved.current = value
  }, [])
  const hasUnsaved = useCallback(() => unsaved.current, [])
  const mayDiscard = async (): Promise<boolean> =>
    !unsaved.current ||
    confirm({
      title: 'Discard Changes?',
      body: 'The open file has unsaved changes. They will be permanently lost.',
      action: 'Discard',
      destructive: true
    })

  function reset(): void {
    unsaved.current = false
    setFile(null)
    setProblem('')
  }

  async function open(path: string): Promise<void> {
    if (!(await mayDiscard())) return
    const result = await window.lockstep.files.read(session, path)
    if (!result.ok) return setProblem(result.message)
    setProblem('')
    unsaved.current = false
    setFile(result.value)
    setOpenCount((count) => count + 1)
  }

  return {
    file,
    openCount,
    problem,
    clearProblem: () => setProblem(''),
    open,
    close: async () => {
      if (await mayDiscard()) reset()
    },
    reset,
    deleted: (path) => path === file?.path && reset(),
    setUnsaved,
    hasUnsaved,
    mayDiscard
  }
}
