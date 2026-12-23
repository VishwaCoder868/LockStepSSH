import { Tooltip as TooltipPrimitive } from 'radix-ui'

export function TooltipProvider(
  props: React.ComponentProps<typeof TooltipPrimitive.Provider>
): React.JSX.Element {
  return <TooltipPrimitive.Provider delayDuration={500} {...props} />
}

interface Props {
  text: string
  children: React.ReactNode
}

export function Tooltip({ text, children }: Props): React.JSX.Element {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          data-slot="tooltip-content"
          sideOffset={6}
          collisionPadding={8}
          className="no-drag z-50 max-w-80 rounded-control bg-black/80 px-2.5 py-1.5 text-[13.5px] break-words text-white"
        >
          {text}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}
