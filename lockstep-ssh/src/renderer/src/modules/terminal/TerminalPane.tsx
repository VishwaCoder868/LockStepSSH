import { Icon } from '@/components/gnome/Icon'
import { IconButton } from '@/components/gnome/IconButton'
import { cn } from '@/lib/utils'
import { TerminalView } from './TerminalView'

/** The height of the bar. A closed terminal still shows its bar, so root stays visible. */
export const TERMINAL_BAR_HEIGHT = 38

interface Props {
  /** For example "normal@prod-web-01". */
  title: string
  /** How the user switched, for example "sudo". */
  method: string | null
  /** Why we cannot know the terminal's user. */
  problem: string | null
  isRoot: boolean
  open: boolean
  /** False while another tab is on the screen. */
  visible: boolean
  onToggle: () => void
}

/** The terminal with its own bar. The bar is red as root, as in the GNOME terminal. */
export function TerminalPane({
  title,
  method,
  problem,
  isRoot,
  open,
  visible,
  onToggle
}: Props): React.JSX.Element {
  return (
    <section aria-label="Terminal" className="flex h-full flex-col overflow-hidden bg-view">
      <div
        style={{ height: TERMINAL_BAR_HEIGHT }}
        className={cn(
          'flex shrink-0 items-center gap-2 pr-1 pl-3 transition-colors duration-200',
          isRoot ? 'bg-root' : 'bg-headerbar'
        )}
      >
        <Icon name="terminal" />
        <h2 className="truncate font-bold" role="status">
          {title}
          {method && <span className="font-normal"> ({method})</span>}
        </h2>
        <span className="min-w-0 flex-1 truncate text-right text-[12.5px] text-muted-foreground">
          {problem}
        </span>
        <IconButton
          icon={open ? 'collapse' : 'expand'}
          label={open ? 'Hide terminal' : 'Show terminal'}
          className="size-[30px]"
          onClick={onToggle}
        />
      </div>
      <TerminalView visible={visible} />
    </section>
  )
}
