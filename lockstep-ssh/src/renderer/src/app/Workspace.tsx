import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { PanelImperativeHandle } from 'react-resizable-panels'
import type { SavedServer } from '@contracts/servers'
import { Banner } from '@/components/gnome/Banner'
import { Toast } from '@/components/gnome/Toast'
import { Button } from '@/components/ui/button'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { cn } from '@/lib/utils'
import { Editor, FileBrowser, type OpenFile } from '../modules/files'
import { useFileUser } from '../modules/privilege'
import { TERMINAL_BAR_HEIGHT, TerminalPane } from '../modules/terminal'
import { useTerminalUser } from '../modules/userTracking'

interface Props {
  server: SavedServer
  /** False while another tab is on the screen. */
  visible: boolean
  /** Not empty: the connection is gone, but there is unsaved text on the screen. */
  lost: string
  openFile: OpenFile
  onLeave: () => void
  /** Reports if the terminal runs as root, for the colour of the tab. */
  onRootChange: (isRoot: boolean) => void
}

/** One connected server. It only puts the modules together. */
export function Workspace({
  server,
  visible,
  lost,
  openFile,
  onLeave,
  onRootChange
}: Props): React.JSX.Element {
  const terminalPanel = useRef<PanelImperativeHandle>(null)
  const [terminalOpen, setTerminalOpen] = useState(true)
  const terminal = useTerminalUser(server.username)
  const { file } = openFile
  const fileUser = useFileUser(server.username)
  // Each user gets their last folder back, for example after `exit`.
  const [folders, setFolders] = useState<Record<string, string>>({})
  const filesAs = fileUser.user
  const rememberFolder = useCallback(
    (path: string) => setFolders((old) => ({ ...old, [filesAs]: path })),
    [filesAs]
  )

  const isRoot = terminal.user === 'root'
  useEffect(() => {
    onRootChange(isRoot)
    return () => onRootChange(false)
  }, [isRoot, onRootChange])

  function toggleTerminal(): void {
    if (terminalOpen) terminalPanel.current?.collapse()
    else terminalPanel.current?.expand()
  }

  return (
    <div className="flex h-full min-w-0 flex-col">
      {lost && (
        <Banner tone="problem" action={<Button onClick={onLeave}>Close Files</Button>}>
          {lost} Your unsaved text is still here. Copy it before you go back.
        </Banner>
      )}
      {!lost && fileUser.wanted && (
        <Banner
          action={!fileUser.opening && <Button onClick={fileUser.unlock}>Unlock Files…</Button>}
        >
          {fileUser.opening ? (
            <>
              Opening the files as <b>{fileUser.wanted}</b>…
            </>
          ) : (
            <>
              The terminal is <b>{fileUser.wanted}</b>, but the files are still shown as{' '}
              <b>{fileUser.user}</b>. {fileUser.problem}
            </>
          )}
        </Banner>
      )}
      {!lost && filesAs !== server.username && (
        <div
          role="status"
          className={cn(
            'shrink-0 px-3 py-1 text-center text-[13px]',
            filesAs === 'root' ? 'bg-root' : 'bg-primary/30'
          )}
        >
          Files and editor work as <b>{filesAs}</b>. Type <code>exit</code> in the terminal to go
          back to {server.username}.
        </div>
      )}

      <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1">
        <ResizablePanel id="files-and-editor" minSize="150px">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel id="files" minSize="240px" defaultSize="42%">
              <FileBrowser
                key={filesAs} // another user: start again, with that user's folder
                startPath={folders[filesAs] ?? null}
                onFolderChange={rememberFolder}
                openPath={file?.path ?? null}
                onOpenFile={openFile.open}
                onDeleted={openFile.deleted}
              />
            </ResizablePanel>
            {file && (
              <>
                <ResizableHandle />
                <ResizablePanel id="editor" minSize="280px" defaultSize="58%">
                  <Suspense fallback={<div className="h-full bg-view" />}>
                    <Editor
                      key={openFile.openCount}
                      file={file}
                      user={filesAs}
                      canSave={!lost}
                      onDirtyChange={openFile.setUnsaved}
                      onClose={openFile.close}
                    />
                  </Suspense>
                </ResizablePanel>
              </>
            )}
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel
          id="terminal"
          panelRef={terminalPanel}
          collapsible
          collapsedSize={`${TERMINAL_BAR_HEIGHT}px`}
          minSize="120px"
          defaultSize="38%"
          onResize={(size) => setTerminalOpen(size.inPixels > TERMINAL_BAR_HEIGHT + 1)}
        >
          <TerminalPane
            title={`${terminal.user ?? server.username}@${server.name}`}
            method={terminal.method}
            problem={terminal.problem}
            isRoot={isRoot}
            open={terminalOpen}
            visible={visible}
            onToggle={toggleTerminal}
          />
        </ResizablePanel>
      </ResizablePanelGroup>

      {openFile.problem && (
        <Toast key={openFile.problem} message={openFile.problem} onClose={openFile.clearProblem} />
      )}
    </div>
  )
}
