import { cn } from '@/lib/utils'

interface Props {
  children: React.ReactNode
  tone?: 'info' | 'problem'
  /** An optional button. */
  action?: React.ReactNode
}

/** A message across the whole width, below the title bar. */
export function Banner({ children, tone = 'info', action }: Props): React.JSX.Element {
  return (
    <div
      role={tone === 'problem' ? 'alert' : 'status'}
      className={cn(
        'flex min-h-[46px] shrink-0 items-center justify-center gap-4 px-3 py-1.5 text-center select-text',
        tone === 'problem' ? 'bg-destructive/35' : 'bg-primary/30'
      )}
    >
      <p className="min-w-0 break-words">{children}</p>
      {action}
    </div>
  )
}
