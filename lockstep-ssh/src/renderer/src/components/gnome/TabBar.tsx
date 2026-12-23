import { cn } from '@/lib/utils'
import { Icon } from './Icon'
import type { IconName } from './iconPaths'
import { StatusDot, type Status } from './StatusDot'

export interface TabInfo {
  id: string
  title: string
  /** Shown when the mouse is over the tab. */
  detail: string
  icon: IconName
  status?: Status
  /** Red, because the terminal in this tab runs as root. */
  danger?: boolean
  canClose: boolean
}

interface Props {
  tabs: TabInfo[]
  active: string
  onSelect: (id: string) => void
  onClose: (id: string) => void
}

/** Tabs below the title bar, as in GNOME apps. A middle click closes a tab. */
export function TabBar({ tabs, active, onSelect, onClose }: Props): React.JSX.Element {
  return (
    <div
      role="tablist"
      aria-label="Open servers"
      className="flex h-[42px] shrink-0 items-center gap-1 overflow-x-auto bg-headerbar px-1.5 shadow-[inset_0_-1px_var(--shade)] transition-colors duration-200 [scrollbar-width:none]"
    >
      {tabs.map((tab) => (
        <div
          key={tab.id}
          ref={(element) => {
            if (tab.id === active) element?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
          }}
          title={tab.detail}
          className={cn(
            'group relative h-[32px] max-w-[220px] min-w-[120px] flex-1 rounded-control transition-colors duration-200',
            tab.danger && 'bg-root/60',
            tab.id === active
              ? tab.danger
                ? 'bg-root'
                : 'bg-pressed'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
          onAuxClick={(event) => event.button === 1 && tab.canClose && onClose(tab.id)}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            className="flex size-full items-center justify-center gap-2 rounded-control px-7"
            onClick={() => onSelect(tab.id)}
          >
            {tab.status ? <StatusDot status={tab.status} /> : <Icon name={tab.icon} />}
            <span className="truncate">{tab.title}</span>
          </button>
          {tab.canClose && (
            <button
              type="button"
              aria-label={`Close ${tab.title}`}
              className={cn(
                'absolute top-1 right-1 grid size-6 place-items-center rounded-full group-hover:opacity-100 hover:bg-secondary-hover focus-visible:opacity-100',
                tab.id !== active && 'opacity-0'
              )}
              onClick={() => onClose(tab.id)}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
