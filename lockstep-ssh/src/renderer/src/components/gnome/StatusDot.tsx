import { cn } from '@/lib/utils'

export type Status = 'connecting' | 'connected' | 'offline'

const LOOK: Record<Status, { color: string; label: string }> = {
  connecting: { color: 'bg-[#e5a50a] animate-pulse', label: 'Connecting' },
  connected: { color: 'bg-[#33d17a]', label: 'Connected' },
  offline: { color: 'bg-[#ed333b]', label: 'Not connected' }
}

export function StatusDot({ status }: { status: Status }): React.JSX.Element {
  return (
    <span
      role="img"
      aria-label={LOOK[status].label}
      title={LOOK[status].label}
      className={cn('size-2 shrink-0 rounded-full', LOOK[status].color)}
    />
  )
}
