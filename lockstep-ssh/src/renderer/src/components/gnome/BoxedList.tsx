import { cn } from '@/lib/utils'

/** A rounded card with rows, as in GNOME Settings. */
export function BoxedList({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-card bg-card shadow-[0_1px_3px_1px_rgb(0_0_6/7%)]">
      {children}
    </div>
  )
}

interface RowProps {
  title: string
  subtitle?: string
  /** The control on the right. */
  children: React.ReactNode
}

export function ActionRow({ title, subtitle, children }: RowProps): React.JSX.Element {
  return (
    <div className="flex min-h-[54px] items-center gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p>{title}</p>
        {subtitle && <p className="text-[12.5px] break-all text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

interface EntryProps extends React.ComponentProps<'input'> {
  label: string
}

/** A text field that fills a whole row. */
export function EntryRow({ label, className, ...props }: EntryProps): React.JSX.Element {
  return (
    <label
      className={cn(
        'block min-h-[54px] px-3 py-[7px] outline-2 -outline-offset-2 outline-transparent transition-[outline-color] duration-200 first:rounded-t-card last:rounded-b-card focus-within:outline-primary/80 has-disabled:opacity-50',
        className
      )}
    >
      <span className="block text-[12px] text-muted-foreground">{label}</span>
      <input
        className="w-full bg-transparent outline-none select-text placeholder:text-muted-foreground/60"
        spellCheck={false}
        autoComplete="off"
        {...props}
      />
    </label>
  )
}

interface SelectProps extends React.ComponentProps<'select'> {
  label: string
}

/** A drop-down list that fills a whole row. */
export function SelectRow({ label, ...props }: SelectProps): React.JSX.Element {
  return (
    <label className="block min-h-[54px] px-3 py-[7px] outline-2 -outline-offset-2 outline-transparent transition-[outline-color] duration-200 first:rounded-t-card last:rounded-b-card focus-within:outline-primary/80">
      <span className="block text-[12px] text-muted-foreground">{label}</span>
      <select
        className="-ml-1 w-full bg-transparent outline-none [&>option]:bg-popover"
        {...props}
      />
    </label>
  )
}
