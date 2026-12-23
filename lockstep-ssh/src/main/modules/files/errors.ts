import type { FileProblem } from '@contracts/files'
import { UserError } from '../../core/errors'

/** A file error whose message is safe and useful to show in the UI. */
export class FileError extends UserError {
  constructor(
    readonly problem: FileProblem,
    message: string
  ) {
    super(message)
  }
}
