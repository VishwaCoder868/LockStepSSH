import type { SavedServer } from '@contracts/servers'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'

export interface ServerActions {
  /** Shows the server's tab, or opens one. */
  onOpen: (server: SavedServer) => void
  onOpenNewTab: (server: SavedServer) => void
  onEdit: (server: SavedServer) => void
  onRemove: (server: SavedServer) => void
  onForgetIdentity: (server: SavedServer) => void
}

interface Props extends ServerActions {
  server: SavedServer
  /** The element that gets the right-click menu. */
  children: React.ReactNode
}

export function ServerMenu({ server, children, ...actions }: Props): React.JSX.Element {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => actions.onOpen(server)}>Open</ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.onOpenNewTab(server)}>
          Open in New Tab
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.onEdit(server)}>Edit…</ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.onForgetIdentity(server)}>
          Forget Identity…
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.onRemove(server)}>
          Remove from List…
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
