import { useState } from 'react'
import type { FolderDetails, ServerFolder, ServerLibrary } from '@contracts/servers'
import { BoxedList, EntryRow, SelectRow } from '@/components/gnome/BoxedList'
import { FormDialog } from '@/components/gnome/FormDialog'
import { folderPaths } from './library'

interface Props {
  library: ServerLibrary
  /** The folder to rename, or null for a new one. */
  folder: ServerFolder | null
  /** Where a new folder goes. */
  parentId: number | null
  onSave: (details: FolderDetails) => Promise<void>
  onClose: () => void
}

export function FolderDialog({
  library,
  folder,
  parentId,
  onSave,
  onClose
}: Props): React.JSX.Element {
  const [name, setName] = useState(folder?.name ?? '')
  const [parent, setParent] = useState(folder ? folder.parentId : parentId)

  async function submit(): Promise<string> {
    try {
      await onSave({ name: name.trim(), parentId: parent })
      return ''
    } catch {
      return 'The folder was not saved.'
    }
  }

  return (
    <FormDialog
      title={folder ? 'Rename Folder' : 'New Folder'}
      action={folder ? 'Rename' : 'Create'}
      canSubmit={name.trim() !== ''}
      onClose={onClose}
      onSubmit={submit}
    >
      <BoxedList>
        <EntryRow
          label="Folder name"
          name="folder-name"
          maxLength={64}
          placeholder="Production"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
        />
        {!folder && library.folders.length > 0 && (
          <SelectRow
            label="Inside"
            name="folder-parent"
            value={parent ?? ''}
            onChange={(event) => setParent(Number(event.target.value) || null)}
          >
            <option value="">Top level</option>
            {folderPaths(library).map((item) => (
              <option key={item.folder.id} value={item.folder.id}>
                {item.path}
              </option>
            ))}
          </SelectRow>
        )}
      </BoxedList>
    </FormDialog>
  )
}
