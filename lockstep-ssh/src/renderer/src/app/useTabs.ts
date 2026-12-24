import { useCallback, useEffect, useRef, useState } from 'react'
import type { SavedServer } from '@contracts/servers'
import type { ServerTabHandle, TabState } from './ServerTab'

/** The first tab. It is always there. */
export const DASHBOARD = 'dashboard'

export interface Tab extends TabState {
  /** Also the session ID of its connection. */
  id: string
}

interface Tabs {
  tabs: Tab[]
  /** A tab's ID, or DASHBOARD. */
  active: string
  show: (id: string) => void
  /** Shows the server's tab, or opens one. */
  open: (server: SavedServer) => void
  openNew: (server: SavedServer) => void
  /** Asks first if there is unsaved text. */
  close: (id: string) => Promise<void>
  setState: (id: string, state: TabState) => void
  /** ServerTab puts its handle here. */
  handle: (id: string) => (handle: ServerTabHandle | null) => void
}

/** Which servers are open, and which one is on the screen. */
export function useTabs(): Tabs {
  const [tabs, setTabs] = useState<Tab[]>([])
  const [active, setActive] = useState(DASHBOARD)
  const handles = useRef(new Map<string, ServerTabHandle>())

  function openNew(server: SavedServer): void {
    const id = crypto.randomUUID()
    setTabs((list) => [...list, { id, server, status: 'connecting', isRoot: false }])
    setActive(id)
  }

  function open(server: SavedServer): void {
    const existing = tabs.find((tab) => tab.server.id === server.id)
    if (existing) setActive(existing.id)
    else openNew(server)
  }

  async function close(id: string): Promise<void> {
    if (id === DASHBOARD) return
    const handle = handles.current.get(id)
    if (handle?.hasUnsaved()) {
      setActive(id) // the user must see what the question is about
      if (!(await handle.mayClose())) return
    }
    const index = tabs.findIndex((tab) => tab.id === id)
    const next = tabs[index + 1] ?? tabs[index - 1]
    setTabs((list) => list.filter((tab) => tab.id !== id))
    setActive((now) => (now === id ? (next?.id ?? DASHBOARD) : now))
  }

  const setState = useCallback((id: string, state: TabState) => {
    setTabs((list) => list.map((tab) => (tab.id === id ? { ...tab, ...state } : tab)))
  }, [])

  function handle(id: string) {
    return (value: ServerTabHandle | null): void => {
      if (value) handles.current.set(id, value)
      else handles.current.delete(id)
    }
  }

  // The same keys as in the GNOME terminal, so they do not disturb the shell.
  const keys = useRef<(event: KeyboardEvent) => boolean>(() => false)
  useEffect(() => {
    keys.current = ({ ctrlKey, shiftKey, altKey, code }) => {
      if (!ctrlKey || altKey) return false
      const all = [DASHBOARD, ...tabs.map((tab) => tab.id)]
      const step = (by: number): void =>
        setActive(all[(all.indexOf(active) + by + all.length) % all.length])
      if (code === 'PageUp' && !shiftKey) step(-1)
      else if (code === 'PageDown' && !shiftKey) step(1)
      else if (code === 'KeyW' && shiftKey) close(active)
      else return false
      return true
    }
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (document.querySelector('[role=dialog], [role=alertdialog]')) return
      if (!keys.current(event)) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return { tabs, active, show: setActive, open, openNew, close, setState, handle }
}
