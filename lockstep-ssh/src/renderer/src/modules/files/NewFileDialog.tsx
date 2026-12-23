import { useState } from 'react'
import { BoxedList, EntryRow } from '@/components/gnome/BoxedList'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'

interface Props {
  onClose: () => void
  /** Returns what went wrong, or an empty text. */
  onCreate: (name: string) => Promise<string>
}

export function NewFileDialog({ onClose, onCreate }: Props): React.JSX.Element {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault()
    const wanted = name.trim()
    if (!wanted || busy) return
    if (wanted.includes('/')) return setProblem('A file name cannot contain “/”.')
    if (wanted === '.' || wanted === '..') return setProblem('This name is not allowed.')
    setBusy(true)
    setProblem(await onCreate(wanted))
    setBusy(false)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center p-1.5">
            <DialogClose asChild>
              <Button className="justify-self-start">Cancel</Button>
            </DialogClose>
            <DialogTitle className="font-bold">New File</DialogTitle>
            <Button
              type="submit"
              variant="suggested"
              className="justify-self-end"
              disabled={!name.trim() || busy}
            >
              Create
            </Button>
          </div>
          <div className="px-4 pt-2 pb-5">
            <BoxedList>
              <EntryRow
                label="File name"
                name="file-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setProblem('')
                }}
                autoFocus
              />
            </BoxedList>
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
