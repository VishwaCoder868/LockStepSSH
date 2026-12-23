import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogClose = DialogPrimitive.Close
export const DialogTitle = DialogPrimitive.Title

export function DialogContent({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>): React.JSX.Element {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="no-drag fixed inset-0 z-40 bg-black/50" />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-describedby={undefined}
        className={cn(
          'no-drag fixed top-1/2 left-1/2 z-50 w-[420px] -translate-1/2 overflow-hidden rounded-dialog bg-popover shadow-[0_0_0_1px_rgb(0_0_0/35%),0_14px_40px_rgb(0_0_0/50%)] outline-none',
          className
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}
