import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { Icon } from './Icon'
import type { IconName } from './iconPaths'

interface Props extends Omit<React.ComponentProps<typeof Button>, 'children' | 'size'> {
  icon: IconName
  /** What the button does. Shown as a tooltip and read by screen readers. */
  label: string
}

export function IconButton({ icon, label, ...props }: Props): React.JSX.Element {
  return (
    <Tooltip text={label}>
      <Button variant="flat" size="icon" aria-label={label} {...props}>
        <Icon name={icon} />
      </Button>
    </Tooltip>
  )
}
