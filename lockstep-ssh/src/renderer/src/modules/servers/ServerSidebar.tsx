import { useEffect, useRef, useState } from 'react'
import type { SavedServer, ServerFolder, ServerLibrary } from '@contracts/servers'
import { HeaderBar } from '@/components/gnome/HeaderBar'
import { Icon } from '@/components/gnome/Icon'
import { IconButton } from '@/components/gnome/IconButton'
import { StatusDot, type Status } from '@/components/gnome/StatusDot'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { cn } from '@/lib/utils'
import { addressOf, childrenOf, countIn, searchServers } from './library'
import { ServerMenu, type ServerActions } from './ServerMenu'

interface Props extends ServerActions {
  library: ServerLibrary
  /** The server of the tab on the screen. */
  activeId: number | null
  /** Only servers with an open tab have a status. */
  statusOf: (serverId: number) => Status | undefined
  onNewServer: (folderId: number | null) => void
  onNewFolder: (parentId: number | null) => void
  onRenameFolder: (folder: ServerFolder) => void
  onRemoveFolder: (folder: ServerFolder) => void
  onMoveServer: (server: SavedServer, folderId: number | null) => void
}

const row =
  'flex w-full min-w-0 items-center gap-2 rounded-control pr-2.5 text-left transition-colors duration-200'
const indent = (depth: number): React.CSSProperties => ({ paddingLeft: 10 + depth * 16 })

/** The saved servers as a tree of folders. Drag a server onto a folder to move it. */
export function ServerSidebar(props: Props): React.JSX.Element {
  const { library, onOpen, onNewServer, onNewFolder } = props
  const [search, setSearch] = useState('')
  const [closed, setClosed] = useState<ReadonlySet<number>>(new Set())
  const [dragged, setDragged] = useState<SavedServer | null>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const found = search.trim() ? searchServers(library, search) : null

  useEffect(() => {
    // Not Ctrl+K or Ctrl+F: the shell uses them.
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || !event.shiftKey || event.code !== 'KeyO') return
      event.preventDefault()
      event.stopPropagation()
      searchField.current?.select()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  function toggle(id: number): void {
    setClosed((old) => {
      const next = new Set(old)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  /** Makes an element accept a dragged server. */
  const dropInto = (folderId: number | null): React.HTMLAttributes<HTMLElement> => ({
    onDragOver: (event) => {
      event.stopPropagation()
      if (dragged && dragged.folderId !== folderId) event.preventDefault()
    },
    onDrop: (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (dragged) props.onMoveServer(dragged, folderId)
      setDragged(null)
    }
  })

  function renderServer(server: SavedServer, depth: number): React.JSX.Element {
    const status = props.statusOf(server.id)
    const active = props.activeId === server.id
    return (
      <li key={`server-${server.id}`}>
        <ServerMenu server={server} {...props}>
          <button
            type="button"
            draggable
            data-server={server.name}
            aria-current={active || undefined}
            className={cn(row, 'min-h-[44px]', active ? 'bg-selected' : 'hover:bg-accent')}
            style={indent(depth)}
            onClick={() => onOpen(server)}
            onDragStart={() => setDragged(server)}
            onDragEnd={() => setDragged(null)}
          >
            <Icon name="server" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate">{server.name}</span>
              <span className="block truncate text-[12px] text-muted-foreground">
                {addressOf(server)}
              </span>
            </span>
            {status && <StatusDot status={status} />}
          </button>
        </ServerMenu>
      </li>
    )
  }

  function renderFolder(folder: ServerFolder, depth: number): React.JSX.Element {
    const open = !closed.has(folder.id)
    return (
      <li key={`folder-${folder.id}`} {...dropInto(folder.id)}>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <button
              type="button"
              data-folder={folder.name}
              aria-expanded={open}
              className={cn(row, 'h-[34px] hover:bg-accent')}
              style={indent(depth)}
              onClick={() => toggle(folder.id)}
            >
              <Icon
                name="next"
                className={cn('size-3 transition-transform duration-200', open && 'rotate-90')}
              />
              <Icon name="folder" />
              <span className="min-w-0 flex-1 truncate font-bold">{folder.name}</span>
              <span className="text-[12px] text-muted-foreground tabular-nums">
                {countIn(library, folder.id)}
              </span>
            </button>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem onSelect={() => onNewServer(folder.id)}>New Server…</ContextMenuItem>
            <ContextMenuItem onSelect={() => onNewFolder(folder.id)}>New Folder…</ContextMenuItem>
            <ContextMenuItem onSelect={() => props.onRenameFolder(folder)}>Rename…</ContextMenuItem>
            <ContextMenuItem onSelect={() => props.onRemoveFolder(folder)}>
              Remove Folder…
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        {open && <ul>{renderLevel(folder.id, depth + 1)}</ul>}
      </li>
    )
  }

  function renderLevel(folderId: number | null, depth: number): React.ReactNode {
    const level = childrenOf(library, folderId)
    return [
      ...level.folders.map((folder) => renderFolder(folder, depth)),
      ...level.servers.map((server) => renderServer(server, depth))
    ]
  }

  return (
    <aside className="flex w-[260px] shrink-0 flex-col bg-sidebar shadow-[inset_-1px_0_var(--shade)] transition-colors duration-200">
      <HeaderBar
        flat
        title="Lockstep"
        start={<IconButton icon="add" label="New server" onClick={() => onNewServer(null)} />}
        end={<IconButton icon="new-folder" label="New folder" onClick={() => onNewFolder(null)} />}
      />
      <label className="mx-1.5 mb-1.5 flex h-[34px] shrink-0 items-center gap-2 rounded-control bg-secondary px-2.5 outline-2 -outline-offset-2 outline-transparent focus-within:outline-primary/80">
        <Icon name="search" className="text-muted-foreground" />
        <input
          ref={searchField}
          type="text"
          aria-label="Search servers"
          title="Ctrl+Shift+O"
          placeholder="Search servers"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSearch('')
            if (event.key === 'Enter' && found?.[0]) {
              onOpen(found[0])
              setSearch('')
            }
          }}
        />
      </label>
      <nav aria-label="Servers" className="flex-1 overflow-y-auto px-1.5 pb-2" {...dropInto(null)}>
        <ul>{found ? found.map((server) => renderServer(server, 0)) : renderLevel(null, 0)}</ul>
        {found?.length === 0 && (
          <p className="px-3 py-2 text-[13px] text-muted-foreground">No server found.</p>
        )}
      </nav>
    </aside>
  )
}
