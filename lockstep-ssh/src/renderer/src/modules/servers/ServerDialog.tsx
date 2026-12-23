import { useState } from 'react'
import type { SavedServer, ServerDetails, ServerLibrary } from '@contracts/servers'
import { ActionRow, BoxedList, EntryRow, SelectRow } from '@/components/gnome/BoxedList'
import { FormDialog } from '@/components/gnome/FormDialog'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { folderPaths } from './library'

interface Props {
  library: ServerLibrary
  /** The server to edit, or null for a new one. */
  server: SavedServer | null
  /** Where a new server goes. */
  folderId: number | null
  onSave: (details: ServerDetails) => Promise<void>
  onClose: () => void
}

export function ServerDialog({
  library,
  server,
  folderId,
  onSave,
  onClose
}: Props): React.JSX.Element {
  const [name, setName] = useState(server?.name ?? '')
  const [folder, setFolder] = useState(server ? server.folderId : folderId)
  const [host, setHost] = useState(server?.host ?? '')
  const [port, setPort] = useState(String(server?.port ?? 22))
  const [username, setUsername] = useState(server?.username ?? '')
  const [useKey, setUseKey] = useState(Boolean(server?.keyPath))
  const [keyPath, setKeyPath] = useState(server?.keyPath ?? null)

  const portNumber = /^\d+$/.test(port.trim()) ? Number(port) : 0
  const portIsValid = portNumber >= 1 && portNumber <= 65535
  const complete = host.trim() && username.trim() && portIsValid && (!useKey || keyPath)

  async function chooseKey(): Promise<void> {
    const path = await window.lockstep.servers.chooseKeyFile()
    if (path) setKeyPath(path)
  }

  async function submit(): Promise<string> {
    try {
      await onSave({
        name: name.trim() || host.trim().slice(0, 64),
        host: host.trim(),
        port: portNumber,
        username: username.trim(),
        keyPath: useKey ? keyPath : null,
        folderId: folder
      })
      return ''
    } catch {
      return 'Not saved. Check the address and the username: one of them is not valid.'
    }
  }

  return (
    <FormDialog
      title={server ? 'Edit Server' : 'New Server'}
      action={server ? 'Save' : 'Add'}
      canSubmit={Boolean(complete)}
      onClose={onClose}
      onSubmit={submit}
    >
      <BoxedList>
        <EntryRow
          label="Name (optional)"
          name="name"
          maxLength={64}
          placeholder="prod-web-01"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
        />
        <SelectRow
          label="Folder"
          name="folder"
          value={folder ?? ''}
          onChange={(event) => setFolder(Number(event.target.value) || null)}
        >
          <option value="">No folder</option>
          {folderPaths(library).map((item) => (
            <option key={item.folder.id} value={item.folder.id}>
              {item.path}
            </option>
          ))}
        </SelectRow>
      </BoxedList>

      <div className="h-4" />
      <BoxedList>
        <EntryRow
          label="Host name or IP address"
          name="host"
          value={host}
          onChange={(event) => setHost(event.target.value)}
        />
        <EntryRow
          label="Port"
          name="port"
          inputMode="numeric"
          value={port}
          onChange={(event) => setPort(event.target.value)}
          aria-invalid={!portIsValid}
          className={portIsValid ? undefined : 'text-destructive-text'}
        />
        <EntryRow
          label="Username"
          name="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
      </BoxedList>

      <div className="h-4" />
      <BoxedList>
        <ActionRow title="Log in with">
          <ToggleGroup
            type="single"
            aria-label="Log in with"
            value={useKey ? 'key' : 'password'}
            onValueChange={(value) => value && setUseKey(value === 'key')}
          >
            <ToggleGroupItem value="password">Password</ToggleGroupItem>
            <ToggleGroupItem value="key">SSH Key</ToggleGroupItem>
          </ToggleGroup>
        </ActionRow>
        {useKey && (
          <ActionRow title="Private key" subtitle={keyPath ?? 'No key chosen'}>
            <Button onClick={chooseKey}>Choose…</Button>
          </ActionRow>
        )}
      </BoxedList>
      <p className="mt-2 px-1 text-[12.5px] text-muted-foreground">
        {useKey
          ? 'Only the path of the key is saved. If it has a passphrase, a separate window asks for it.'
          : 'The password is not saved. A separate window asks for it when you connect.'}
      </p>
    </FormDialog>
  )
}
