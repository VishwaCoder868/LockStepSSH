import type { SavedServer, ServerLibrary } from '@contracts/servers'
import logo from '@/assets/logo.svg'
import { Icon } from '@/components/gnome/Icon'
import { StatusDot, type Status } from '@/components/gnome/StatusDot'
import { Button } from '@/components/ui/button'
import { addressOf, childrenOf, folderPaths } from './library'
import { ServerMenu, type ServerActions } from './ServerMenu'

interface Props extends ServerActions {
  library: ServerLibrary
  statusOf: (serverId: number) => Status | undefined
  onNewServer: () => void
  onNewFolder: () => void
}

/** The first tab: all servers, grouped by folder. */
export function Dashboard(props: Props): React.JSX.Element {
  const { library, statusOf, onNewServer, onNewFolder } = props

  if (library.servers.length === 0 && library.folders.length === 0) {
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="max-w-[420px] text-center">
          <img src={logo} alt="" className="mx-auto mb-6 size-28" />
          <h2 className="text-[24px] font-extrabold">No Servers Yet</h2>
          <p className="mt-2 mb-7">
            Add a server once, and open it with one click the next time. Use folders such as
            Production and Staging to keep them in order.
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="suggested" className="rounded-full px-6" onClick={onNewServer}>
              Add Server…
            </Button>
            <Button className="rounded-full px-6" onClick={onNewFolder}>
              New Folder…
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const open = library.servers.filter((server) => statusOf(server.id))
  const groups = [
    { key: 'open', title: 'Open Now', servers: open },
    ...folderPaths(library).map(({ folder, path }) => ({
      key: `folder-${folder.id}`,
      title: path,
      servers: childrenOf(library, folder.id).servers
    })),
    { key: 'none', title: 'Without Folder', servers: childrenOf(library, null).servers }
  ].filter(({ servers }) => servers.length > 0)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1080px] px-6 pt-6 pb-10">
        {groups.length === 0 && (
          <p className="py-16 text-center text-muted-foreground">
            Your folders are empty. Right-click a folder to add a server.
          </p>
        )}
        {groups.map(({ key, title, servers }) => (
          <section key={key} aria-label={title} className="mb-7">
            <h2 className="mb-2.5 font-bold">
              {title}{' '}
              <span className="font-normal text-muted-foreground tabular-nums">
                {servers.length}
              </span>
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
              {servers.map((server) => (
                <li key={server.id}>
                  <ServerCard {...props} server={server} status={statusOf(server.id)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

interface CardProps extends ServerActions {
  server: SavedServer
  status: Status | undefined
}

function ServerCard({ server, status, ...actions }: CardProps): React.JSX.Element {
  return (
    <ServerMenu server={server} {...actions}>
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-card bg-card px-3.5 py-3 text-left shadow-[0_1px_3px_1px_rgb(0_0_6/7%)] transition-colors duration-200 hover:bg-secondary-hover active:bg-pressed"
        onClick={() => actions.onOpen(server)}
      >
        <Icon name="server" className="size-6" />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block truncate font-bold">{server.name}</span>
          <span className="block truncate text-[12.5px] text-muted-foreground">
            {addressOf(server)}
          </span>
        </span>
        {status && <StatusDot status={status} />}
      </button>
    </ServerMenu>
  )
}
