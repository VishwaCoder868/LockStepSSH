import { dialog, type BrowserWindow } from 'electron'
import { FILES, type FileResult, type SaveRequest } from '@contracts/files'
import { handle } from '../../core/ipc'
import { blocked, inSession, text, type InSession } from '../../core/validation'
import { FileError } from './errors'
import type { FileService } from './fileService'

/** The files of one session. `server` and `user` are for questions to the user. */
export interface SessionFiles {
  files: FileService
  server: string
  /** Who the files are changed as. */
  user: string
}

/** `find` returns the files of one session, or undefined if it is not connected. */
export function registerFilesIpc(find: (sessionId: string) => SessionFiles | undefined): void {
  /** Runs one file action and turns an error into an answer that the UI can show. */
  async function answer<T>(
    sessionId: string,
    run: (session: SessionFiles) => Promise<T>
  ): Promise<FileResult<T>> {
    try {
      const session = find(sessionId)
      if (!session) throw new FileError('other', 'Not connected to a server.')
      return { ok: true, value: await run(session) }
    } catch (error) {
      if (error instanceof FileError) {
        return { ok: false, problem: error.problem, message: error.message }
      }
      return {
        ok: false,
        problem: 'other',
        message: `Unexpected error: ${(error as Error).message}`
      }
    }
  }

  /** Registers an action that needs no question. */
  function action<Input, Output>(
    channel: string,
    parse: (args: unknown[]) => Input,
    run: (files: FileService, input: Input) => Promise<Output>
  ): void {
    handle(channel, inSession(parse), ({ sessionId, input }: InSession<Input>) =>
      answer(sessionId, ({ files }) => run(files, input))
    )
  }

  action(FILES.list, pathOrHome, (files, path) => files.list(path))
  action(FILES.read, remotePath, (files, path) => files.open(path))
  action(FILES.save, saveRequest, (files, request) => files.save(request))
  action(FILES.create, remotePath, (files, path) => files.create(path))
  handle(FILES.remove, inSession(remotePath), ({ sessionId, input: path }, window) =>
    answer(sessionId, async (session) => {
      const { files } = session
      await confirmDelete(path, session, window)
      // The connection or user may have changed while the question was open.
      if (files !== find(sessionId)?.files)
        throw new FileError('other', 'Nothing was deleted: not connected.')
      await files.remove(path)
    })
  )
}

/** The question is asked here, not in the UI, so nothing in the UI can skip it. */
async function confirmDelete(
  path: string,
  { server, user }: SessionFiles,
  window: BrowserWindow
): Promise<void> {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    title: 'Delete',
    message: `Delete ${path}?`,
    detail: `It is removed from the server “${server}” as the user ${user}. You cannot undo this.`,
    buttons: ['Cancel', 'Delete'],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  })
  if (response !== 1) throw new FileError('cancelled', 'Nothing was deleted.')
}

/** A full path on the server, such as /home/nopass/hello.txt. */
function remotePath(args: unknown[]): string {
  const [path] = args
  if (typeof path !== 'string' || !/^\/[^\0]{0,4095}$/.test(path)) throw blocked('path')
  return path
}

const pathOrHome = (args: unknown[]): string | null => (args[0] === null ? null : remotePath(args))

function saveRequest(args: unknown[]): SaveRequest {
  const { path, text: content, version } = (args[0] ?? {}) as Record<string, unknown>
  if (version !== null && typeof version !== 'string') throw blocked('version')
  return { path: remotePath([path]), text: text([content]), version }
}
