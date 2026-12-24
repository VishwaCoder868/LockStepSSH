import { useState } from 'react'
import type { SavedServer, ServerFolder } from '@contracts/servers'
import { ConfirmDialog } from '@/components/gnome/ConfirmDialog'
import { HeaderBar } from '@/components/gnome/HeaderBar'
import type { Status } from '@/components/gnome/StatusDot'
import { TabBar, type TabInfo } from '@/components/gnome/TabBar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { confirm } from '@/lib/confirm'
import { SessionContext } from '@/lib/session'
import { forgetIdentity } from '../modules/connection'
import {
  addressOf,
  Dashboard,
  FolderDialog,
  ServerDialog,
  ServerSidebar,
  useLibrary
} from '../modules/servers'
import { WindowControls } from '../modules/window'
import { ServerTab } from './ServerTab'
import { DASHBOARD, useTabs } from './useTabs'

type OpenDialog =
  | { kind: 'server'; server: SavedServer | null; folderId: number | null }
  | { kind: 'folder'; folder: ServerFolder | null; parentId: number | null }

/** The main window: saved servers on the left, tabs on the right. */
function App(): React.JSX.Element {
  const { library, ready, saveServer, removeServer, saveFolder, removeFolder } = useLibrary()
  const { tabs, active, show, open, openNew, close, setState, handle } = useTabs()
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const activeTab = tabs.find((tab) => tab.id === active)

  /** If a server has more than one tab, a connected one counts. */
  function statusOf(serverId: number): Status | undefined {
    const states = tabs.filter((tab) => tab.server.id === serverId).map((tab) => tab.status)
    return states.find((status) => status === 'connected') ?? states[0]
  }

  const serverActions = {
    onOpen: open,
    onOpenNewTab: openNew,
    onEdit: (server: SavedServer) => setDialog({ kind: 'server', server, folderId: null }),
    onForgetIdentity: (server: SavedServer) => forgetIdentity(server.id),
    onRemove: async (server: SavedServer) => {
      const yes = await confirm({
        title: `Remove ${server.name}?`,
        body: 'It is only removed from this list. Nothing changes on the server.',
        action: 'Remove',
        destructive: true
      })
      if (yes) await removeServer(server.id)
    }
  }

  async function askRemoveFolder(folder: ServerFolder): Promise<void> {
    const yes = await confirm({
      title: `Remove the folder ${folder.name}?`,
      body: 'Its servers are not removed. They move one level up.',
      action: 'Remove',
      destructive: true
    })
    if (yes) await removeFolder(folder.id)
  }

  const tabInfos: TabInfo[] = [
    {
      id: DASHBOARD,
      title: 'Dashboard',
      detail: 'All servers',
      icon: 'dashboard',
      canClose: false
    },
    ...tabs.map(({ id, server, status, isRoot }) => ({
      id,
      title: server.name,
      detail: addressOf(server) + (isRoot ? ' (terminal is root)' : ''),
      icon: 'server' as const,
      status,
      danger: isRoot,
      canClose: true
    }))
  ]

  return (
    <TooltipProvider>
      <div className="flex h-screen">
        <ServerSidebar
          {...serverActions}
          library={library}
          activeId={activeTab?.server.id ?? null}
          statusOf={statusOf}
          onNewServer={(folderId) => setDialog({ kind: 'server', server: null, folderId })}
          onNewFolder={(parentId) => setDialog({ kind: 'folder', folder: null, parentId })}
          onRenameFolder={(folder) => setDialog({ kind: 'folder', folder, parentId: null })}
          onRemoveFolder={askRemoveFolder}
          onMoveServer={({ id, ...details }, folderId) => saveServer(id, { ...details, folderId })}
        />
        <main className="flex min-w-0 flex-1 flex-col">
          <HeaderBar
            title={activeTab?.server.name ?? 'Dashboard'}
            subtitle={activeTab && addressOf(activeTab.server)}
            end={<WindowControls />}
          />
          <TabBar tabs={tabInfos} active={active} onSelect={show} onClose={close} />
          <div className="relative min-h-0 flex-1">
            {active === DASHBOARD && ready && (
              <Dashboard
                {...serverActions}
                library={library}
                statusOf={statusOf}
                onNewServer={() => setDialog({ kind: 'server', server: null, folderId: null })}
                onNewFolder={() => setDialog({ kind: 'folder', folder: null, parentId: null })}
              />
            )}
            {tabs.map((tab) => (
              <SessionContext key={tab.id} value={tab.id}>
                <ServerTab
                  ref={handle(tab.id)}
                  id={tab.id}
                  server={library.servers.find(({ id }) => id === tab.server.id) ?? tab.server}
                  visible={tab.id === active}
                  onStateChange={setState}
                />
              </SessionContext>
            ))}
          </div>
        </main>
      </div>

      {dialog?.kind === 'server' && (
        <ServerDialog
          library={library}
          server={dialog.server}
          folderId={dialog.folderId}
          onClose={() => setDialog(null)}
          onSave={async (details) => {
            await saveServer(dialog.server?.id ?? null, details)
            setDialog(null)
          }}
        />
      )}
      {dialog?.kind === 'folder' && (
        <FolderDialog
          library={library}
          folder={dialog.folder}
          parentId={dialog.parentId}
          onClose={() => setDialog(null)}
          onSave={async (details) => {
            await saveFolder(dialog.folder?.id ?? null, details)
            setDialog(null)
          }}
        />
      )}
      <ConfirmDialog />
    </TooltipProvider>
  )
}

export default App
