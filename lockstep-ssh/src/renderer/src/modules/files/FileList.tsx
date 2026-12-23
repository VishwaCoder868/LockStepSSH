import { useEffect, useRef } from 'react'
import type { FileEntry } from '@contracts/files'
import { Icon } from '@/components/gnome/Icon'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { cn } from '@/lib/utils'
import { dateText, iconFor, sizeText } from './format'

interface Props {
  entries: FileEntry[]
  selected: string | null
  onSelect: (name: string) => void
  onOpen: (entry: FileEntry) => void
  onDelete: (entry: FileEntry) => void
}

// In a narrow panel the less important columns disappear first.
const COLUMNS = {
  size: 'w-[92px] @max-[340px]:hidden',
  owner: 'w-[96px] @max-[520px]:hidden',
  permissions: 'w-[116px] @max-[640px]:hidden',
  modified: 'w-[104px] @max-[430px]:hidden'
}

/** One click selects, a double click opens, as in the GNOME file manager. */
export function FileList({
  entries,
  selected,
  onSelect,
  onOpen,
  onDelete
}: Props): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null)
  const index = entries.findIndex((entry) => entry.name === selected)

  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  function onKeyDown(event: React.KeyboardEvent): void {
    const entry = entries[index]
    const jump: Record<string, number> = {
      ArrowDown: Math.min(index + 1, entries.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: entries.length - 1
    }
    if (event.key in jump) {
      const next = entries[jump[event.key]]
      if (next) onSelect(next.name)
    } else if (event.key === 'Enter' && entry) onOpen(entry)
    else if (event.key === 'Delete' && entry) onDelete(entry)
    else return
    event.preventDefault()
  }

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="flex h-[30px] shrink-0 items-center gap-3 border-b border-border pr-6 pl-3 text-[13px] font-bold text-muted-foreground">
        <span className="flex-1">Name</span>
        <span className={cn(COLUMNS.size, 'text-right')}>Size</span>
        <span className={COLUMNS.owner}>Owner</span>
        <span className={COLUMNS.permissions}>Permissions</span>
        <span className={COLUMNS.modified}>Modified</span>
      </div>
      <div
        ref={list}
        role="listbox"
        aria-label="Files"
        aria-activedescendant={index >= 0 ? `file-${index}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto p-1.5 [scrollbar-gutter:stable]',
          index >= 0 && 'outline-none' // the selected row already shows the focus
        )}
      >
        {entries.map((entry, position) => (
          <ContextMenu key={entry.name} onOpenChange={(open) => open && onSelect(entry.name)}>
            <ContextMenuTrigger asChild>
              <div
                id={`file-${position}`}
                role="option"
                aria-selected={entry.name === selected}
                data-name={entry.name}
                onClick={() => onSelect(entry.name)}
                onDoubleClick={() => onOpen(entry)}
                className="flex h-9 items-center gap-3 rounded-[6px] px-1.5 hover:bg-accent aria-selected:bg-primary/40"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <img src={iconFor(entry)} alt="" draggable={false} className="size-6 shrink-0" />
                  <span className="truncate">{entry.name}</span>
                  {entry.isLink && (
                    <span className="flex shrink-0 items-center text-[12px] text-muted-foreground">
                      <Icon name="forward" className="mr-0.5 size-3" />
                      link
                    </span>
                  )}
                </span>
                <span className={cn(COLUMNS.size, 'text-right text-muted-foreground tabular-nums')}>
                  {entry.kind === 'file' && sizeText(entry.size)}
                </span>
                <span className={cn(COLUMNS.owner, 'truncate text-muted-foreground')}>
                  {entry.owner}
                </span>
                <span
                  className={cn(COLUMNS.permissions, 'font-mono text-[13px] text-muted-foreground')}
                >
                  {entry.permissions}
                </span>
                <span className={cn(COLUMNS.modified, 'text-muted-foreground')}>
                  {dateText(entry.modified)}
                </span>
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem shortcut="Enter" onSelect={() => onOpen(entry)}>
                Open
              </ContextMenuItem>
              <ContextMenuItem shortcut="Delete" onSelect={() => onDelete(entry)}>
                Delete…
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        ))}
        {entries.length === 0 && (
          <p className="pt-16 text-center text-[20px] font-extrabold text-muted-foreground">
            Folder is Empty
          </p>
        )}
      </div>
    </div>
  )
}
