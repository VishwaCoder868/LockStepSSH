import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { setAsker, type Question } from '@/lib/confirm'

/** Shows the questions from confirm(). The app needs exactly one. */
export function ConfirmDialog(): React.JSX.Element {
  const [question, setQuestion] = useState<Question | null>(null)
  const [open, setOpen] = useState(false)
  const reply = useRef<(yes: boolean) => void>(() => {})

  useEffect(() => {
    setAsker((next) => {
      reply.current(false) // an older question that is still open counts as "no"
      setQuestion(next)
      setOpen(true)
      return new Promise((resolve) => (reply.current = resolve))
    })
    return () => setAsker(null)
  }, [])

  function answer(yes: boolean): void {
    setOpen(false)
    reply.current(yes)
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && answer(false)}>
      <AlertDialogContent>
        <AlertDialogTitle>{question?.title}</AlertDialogTitle>
        <AlertDialogDescription>{question?.body}</AlertDialogDescription>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <AlertDialogCancel asChild>
            <Button>Cancel</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild onClick={() => answer(true)}>
            <Button variant={question?.destructive ? 'destructive' : 'suggested'}>
              {question?.action}
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
