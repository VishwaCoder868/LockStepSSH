import { cn } from '@/lib/utils'

interface Props {
  title: string
  subtitle?: string
  /** Buttons on the left. */
  start?: React.ReactNode
  /** Buttons on the right. */
  end?: React.ReactNode
  /** No own background, as in simple GNOME windows. */
  flat?: boolean
}

/** The GNOME title bar. Drag it to move the window. */
export function HeaderBar({ title, subtitle, start, end, flat }: Props): React.JSX.Element {
  return (
    <header
      className={cn(
        'titlebar grid h-[47px] shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-1.5 transition-colors duration-200',
        !flat && 'bg-headerbar shadow-[inset_0_-1px_var(--shade)]'
      )}
    >
      <div className="flex items-center gap-1.5">{start}</div>
      <div className="min-w-0 text-center leading-tight">
        <h1 className="truncate font-bold">{title}</h1>
        {subtitle && <p className="truncate text-[12px] text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex items-center justify-end gap-1.5">{end}</div>
    </header>
  )
}
