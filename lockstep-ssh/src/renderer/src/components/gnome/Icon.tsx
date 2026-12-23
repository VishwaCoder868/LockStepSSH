import { cn } from '@/lib/utils'
import { iconPaths, type IconName } from './iconPaths'

interface Props {
  name: IconName
  className?: string
}

/** A GNOME symbolic icon. It takes the colour of the text around it. */
export function Icon({ name, className }: Props): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" className={cn('size-4 shrink-0 fill-current', className)} aria-hidden>
      {iconPaths[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}
