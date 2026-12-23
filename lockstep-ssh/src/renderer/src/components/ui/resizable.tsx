import { Group, Panel, Separator } from 'react-resizable-panels'
import { cn } from '@/lib/utils'

export const ResizablePanelGroup = Group
export const ResizablePanel = Panel

/** The thin line between two panels. Drag it to change their size. */
export function ResizableHandle({
  className,
  ...props
}: React.ComponentProps<typeof Separator>): React.JSX.Element {
  return (
    <Separator
      data-slot="resizable-handle"
      className={cn(
        'shrink-0 bg-[#161616] transition-colors focus-visible:bg-primary aria-[orientation=horizontal]:h-px aria-[orientation=vertical]:w-px',
        className
      )}
      {...props}
    />
  )
}
