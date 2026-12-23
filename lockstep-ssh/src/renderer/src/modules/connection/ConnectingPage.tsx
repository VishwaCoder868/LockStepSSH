import { Icon } from '@/components/gnome/Icon'
import { Button } from '@/components/ui/button'

interface Props {
  name: string
  address: string
  /** Empty while we are connecting. */
  problem: string
  onRetry: () => void
  onCancel: () => void
}

/** Shown in a tab until its server is connected. */
export function ConnectingPage({
  name,
  address,
  problem,
  onRetry,
  onCancel
}: Props): React.JSX.Element {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-[480px] text-center">
        <Icon name="server" className="mx-auto mb-6 size-20 text-muted-foreground" />
        <h2 className="text-[22px] font-extrabold break-words">
          {problem ? `Not Connected to ${name}` : `Connecting to ${name}…`}
        </h2>
        <p role="status" className="mt-2 mb-7 break-words select-text">
          {problem || address}
        </p>
        {problem ? (
          <Button variant="suggested" className="rounded-full px-8" onClick={onRetry}>
            Connect
          </Button>
        ) : (
          <Button className="rounded-full px-8" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  )
}
