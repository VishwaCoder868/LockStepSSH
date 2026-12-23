import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-control font-bold whitespace-nowrap transition-colors duration-200 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-secondary hover:bg-secondary-hover active:bg-[rgb(247_247_247/30%)]',
        suggested: 'bg-primary text-white hover:brightness-110 active:brightness-90',
        destructive: 'bg-destructive text-white hover:brightness-110 active:brightness-90',
        flat: 'hover:bg-accent active:bg-pressed aria-pressed:bg-selected'
      },
      size: {
        default: 'px-4',
        icon: 'w-[34px]'
      }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps): React.JSX.Element {
  const classes = cn(buttonVariants({ variant, size }), className)
  if (asChild) return <Slot.Root data-slot="button" className={classes} {...props} />
  return <button data-slot="button" type={type} className={classes} {...props} />
}
