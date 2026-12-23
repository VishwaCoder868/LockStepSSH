import { useEffect, useState } from 'react'
import type { FileEntry } from '@contracts/files'
import { IconButton } from '@/components/gnome/IconButton'
import { Toast } from '@/components/gnome/Toast'
import { useSession } from '@/lib/session'
import { FileList } from './FileList'
import { join, nameOf, parentOf } from './format'
import { NewFileDialog } from './NewFileDialog'
import { PathBar } from './PathBar'
import { Places } from './Places'
import { useFolder } from './useFolder'

interface Props {
  /** Where to start. null: the home folder. */
  startPath: string | null
  onFolderChange: (path: string) => void
  /** The file in the editor. */
  openPath: string | null
  onOpenFile: (path: string) => void
  onDeleted: (path: string) => void
}

export function FileBrowser({
  startPath,
  onFolderChange,
  openPath,
  onOpenFile,
  onDeleted
}: Props): React.JSX.Element {
  const session = useSession()
  const { folder, home, error, setError, go, back, forward, refresh, ...can } = useFolder(startPath)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const path = folder?.path ?? '/'
  useEffect(() => {
    if (folder) onFolderChange(folder.path)
  }, [folder, onFolderChange])
  const marked = selectedPath ?? openPath
  const selected = marked && parentOf(marked) === path ? nameOf(marked) : null

  function open(entry: FileEntry): void {
    const target = join(path, entry.name)
    if (entry.kind === 'folder') go(target)
    else if (entry.kind === 'file') onOpenFile(target)
    else setError(`This is not a file or folder: ${target}`)
  }

  async function remove(entry: FileEntry): Promise<void> {
    const target = join(path, entry.name)
    // The backend asks the user first.
    const result = await window.lockstep.files.remove(session, target)
    if (result.ok) {
      onDeleted(target)
      setSelectedPath(null)
      await refresh()
    } else if (result.problem !== 'cancelled') {
      setError(result.message)
    }
  }

  async function create(name: string): Promise<string> {
    const target = join(path, name)
    const result = await window.lockstep.files.create(session, target)
    if (!result.ok) return result.message
    setCreating(false)
    setSelectedPath(target)
    await refresh()
    onOpenFile(target)
    return ''
  }

  return (
    <section
      aria-label="Files"
      className="flex h-full flex-col bg-view"
      onKeyDown={(event) => {
        if (event.ctrlKey && event.key === 'l') {
          event.currentTarget.querySelector<HTMLElement>('[data-edit-path]')?.click()
        }
      }}
    >
      <div className="flex h-[46px] shrink-0 items-center gap-1 bg-background px-1.5 shadow-[inset_0_-1px_var(--shade)]">
        <IconButton icon="back" label="Back" disabled={!can.canGoBack} onClick={back} />
        <IconButton icon="forward" label="Forward" disabled={!can.canGoForward} onClick={forward} />
        <IconButton
          icon="up"
          label="Parent folder"
          disabled={path === '/'}
          onClick={() => go(parentOf(path))}
        />
        <PathBar path={path} onGo={go} onProblem={setError} />
        <IconButton
          icon="new-file"
          label="New file"
          disabled={!folder}
          onClick={() => setCreating(true)}
        />
        <IconButton icon="refresh" label="Reload" disabled={!folder} onClick={refresh} />
      </div>

      {home && <Places path={path} home={home} onGo={go} />}

      {folder && (
        <FileList
          key={path}
          entries={folder.entries}
          selected={selected}
          onSelect={(name) => setSelectedPath(join(path, name))}
          onOpen={open}
          onDelete={remove}
        />
      )}

      {creating && <NewFileDialog onClose={() => setCreating(false)} onCreate={create} />}
      {error && <Toast key={error} message={error} onClose={() => setError('')} />}
    </section>
  )
}
