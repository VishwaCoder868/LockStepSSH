import { AlertDialog as AlertDialogPrimitive } from 'radix-ui'

export const AlertDialog = AlertDialogPrimitive.Root
export const AlertDialogAction = AlertDialogPrimitive.Action
export const AlertDialogCancel = AlertDialogPrimitive.Cancel

export function AlertDialogContent(
  props: React.ComponentProps<typeof AlertDialogPrimitive.Content>
): React.JSX.Element {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay className="no-drag fixed inset-0 z-40 bg-black/50" />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        className="no-drag fixed top-1/2 left-1/2 z-50 w-[372px] -translate-1/2 rounded-dialog bg-popover p-6 text-center shadow-[0_0_0_1px_rgb(0_0_0/35%),0_14px_40px_rgb(0_0_0/50%)] outline-none"
        {...props}
      />
    </AlertDialogPrimitive.Portal>
  )
}

export function AlertDialogTitle(
  props: React.ComponentProps<typeof AlertDialogPrimitive.Title>
): React.JSX.Element {
  return <AlertDialogPrimitive.Title className="text-[20px] font-extrabold" {...props} />
}

export function AlertDialogDescription(
  props: React.ComponentProps<typeof AlertDialogPrimitive.Description>
): React.JSX.Element {
  return <AlertDialogPrimitive.Description className="mt-2.5 break-words" {...props} />
}
