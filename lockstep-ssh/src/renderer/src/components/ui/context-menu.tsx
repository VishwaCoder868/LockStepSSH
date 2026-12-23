import { ContextMenu as ContextMenuPrimitive } from 'radix-ui'

export const ContextMenu = ContextMenuPrimitive.Root
export const ContextMenuTrigger = ContextMenuPrimitive.Trigger

export function ContextMenuContent(
  props: React.ComponentProps<typeof ContextMenuPrimitive.Content>
): React.JSX.Element {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        data-slot="context-menu-content"
        collisionPadding={8}
        className="no-drag z-50 min-w-48 rounded-[15px] bg-popover p-1.5 shadow-[0_0_0_1px_rgb(0_0_0/30%),0_2px_14px_3px_rgb(0_0_0/25%)] outline-none"
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  )
}

interface ItemProps extends React.ComponentProps<typeof ContextMenuPrimitive.Item> {
  shortcut?: string
}

export function ContextMenuItem({ shortcut, children, ...props }: ItemProps): React.JSX.Element {
  return (
    <ContextMenuPrimitive.Item
      data-slot="context-menu-item"
      className="flex h-[34px] items-center gap-8 rounded-control px-3 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-selected"
      {...props}
    >
      {children}
      {shortcut && <span className="ml-auto text-muted-foreground">{shortcut}</span>}
    </ContextMenuPrimitive.Item>
  )
}
