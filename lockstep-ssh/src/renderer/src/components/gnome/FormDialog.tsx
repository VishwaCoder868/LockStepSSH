import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'

interface Props {
  title: string
  /** The text of the button that saves, for example "Create". */
  action: string
  canSubmit: boolean
  onClose: () => void
  /** Returns what went wrong, or an empty text. */
  onSubmit: () => Promise<string>
  children: React.ReactNode
}

/** A GNOME dialog with Cancel on the left and the action on the right. */
export function FormDialog({
  title,
  action,
  canSubmit,
  onClose,
  onSubmit,
  children
}: Props): React.JSX.Element {
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    if (!canSubmit || busy) return
    setBusy(true)
    setProblem('')
    setProblem(await onSubmit())
    setBusy(false)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100vh-32px)] flex-col">
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center p-1.5">
            <DialogClose asChild>
              <Button className="justify-self-start">Cancel</Button>
            </DialogClose>
            <DialogTitle className="font-bold">{title}</DialogTitle>
            <Button
              type="submit"
              variant="suggested"
              className="justify-self-end"
              disabled={!canSubmit || busy}
            >
              {action}
            </Button>
          </div>
          <div className="min-h-0 overflow-y-auto px-4 pt-2 pb-5">
            {children}
            <p
              role="alert"
              className="mt-2 min-h-5 px-1 text-[13px] break-words text-destructive-text select-text"
            >
              {problem}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
