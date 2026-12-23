export interface Question {
  title: string
  body: string
  /** The text of the button that says yes, for example "Discard". */
  action: string
  destructive?: boolean
}

type Asker = (question: Question) => Promise<boolean>

let asker: Asker | null = null

/** Used only by ConfirmDialog, which shows the questions. */
export function setAsker(next: Asker | null): void {
  asker = next
}

/** Asks the user a yes/no question. No dialog on screen counts as "no". */
export const confirm: Asker = (question) => asker?.(question) ?? Promise.resolve(false)
