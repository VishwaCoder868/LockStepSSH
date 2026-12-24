import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from 'react'
import type { SavedServer } from '@contracts/servers'
import type { Status } from '@/components/gnome/StatusDot'
import { cn } from '@/lib/utils'
import { ConnectingPage, useConnection } from '../modules/connection'
import { useOpenFile } from '../modules/files'
import { addressOf } from '../modules/servers'
import { Workspace } from './Workspace'

export interface TabState {
  status: Status
  /** While connected: the server we are really connected to. */
  server: SavedServer
  isRoot: boolean
}

export interface ServerTabHandle {
  hasUnsaved: () => boolean
  /** Asks first if there is unsaved text. */
  mayClose: () => Promise<boolean>
}

interface Props {
  id: string
  server: SavedServer
  visible: boolean
  onStateChange: (id: string, state: TabState) => void
  ref: Ref<ServerTabHandle>
}

const STATUS = {
  connecting: 'connecting',
  connected: 'connected',
  failed: 'offline',
  lost: 'offline'
} as const

/** One open server. It stays alive while another tab is on the screen. */
export function ServerTab({ id, server, visible, onStateChange, ref }: Props): React.JSX.Element {
  const openFile = useOpenFile()
  const { reset, mayDiscard } = openFile
  const { state, retry, cancel, leaveLost } = useConnection(server.id, openFile.hasUnsaved)
  const [isRoot, setIsRoot] = useState(false)
  const status = STATUS[state.phase]

  const shown = state.phase === 'connected' ? state.server : server

  useEffect(
    () => onStateChange(id, { status, isRoot, server: shown }),
    [id, status, isRoot, shown, onStateChange]
  )
  useImperativeHandle(ref, () => ({ hasUnsaved: openFile.hasUnsaved, mayClose: mayDiscard }))

  const closeFiles = useCallback(async () => {
    if (!(await mayDiscard())) return
    reset()
    leaveLost()
  }, [mayDiscard, reset, leaveLost])

  function connectAgain(): void {
    reset() // a file from the old connection may have changed
    retry()
  }

  return (
    <div
      role="tabpanel"
      aria-label={server.name}
      inert={!visible}
      // Hidden tabs keep their size but are not drawn, so they need almost no work.
      className={cn('absolute inset-0', !visible && 'invisible [content-visibility:hidden]')}
    >
      {state.phase === 'connected' || state.phase === 'lost' ? (
        <Workspace
          server={shown}
          visible={visible}
          lost={state.phase === 'lost' ? state.problem : ''}
          openFile={openFile}
          onLeave={closeFiles}
          onRootChange={setIsRoot}
        />
      ) : (
        <ConnectingPage
          name={server.name}
          address={addressOf(server)}
          problem={state.phase === 'failed' ? state.problem : ''}
          onRetry={connectAgain}
          onCancel={cancel}
        />
      )}
    </div>
  )
}
