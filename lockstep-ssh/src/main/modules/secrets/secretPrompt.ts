import { BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { join } from 'path'
import { SECRET_IPC, type SecretDetails } from '@contracts/secrets'
import { isPage, pageUrl } from '../../core/window'

/**
 * Opens the small password window and waits for the user.
 * Returns the text, or null if the user cancelled or `signal` was aborted.
 *
 * Why a separate window: the main UI runs the terminal and editor, which handle data
 * from servers. This window runs nothing else, so that data can never reach a password.
 */
export function askSecret(
  parent: BrowserWindow,
  details: SecretDetails,
  signal: AbortSignal
): Promise<string | null> {
  if (signal.aborted || parent.isDestroyed()) return Promise.resolve(null)

  return new Promise((resolve) => {
    const window = new BrowserWindow({
      parent,
      modal: true,
      title: details.title,
      width: 420,
      height: 356,
      frame: false,
      backgroundColor: '#3e3e3e', // same as --dialog
      resizable: false,
      minimizable: false,
      maximizable: false,
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/secret.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: false,
        spellcheck: false,
        partition: 'secret-prompt' // own session, kept in memory only
      }
    })

    let answer: string | null = null
    const close = (): void => {
      if (!window.isDestroyed()) window.destroy()
    }
    // Close just after the reply is sent, so the page gets its answer first.
    const closeAfterReply = (): void => {
      setImmediate(close)
    }

    // These handlers belong to this one window. Other windows cannot reach them.
    const handle = <T>(channel: string, run: (value: unknown) => T): void =>
      window.webContents.ipc.handle(channel, (event: IpcMainInvokeEvent, value: unknown) => {
        const frame = event.senderFrame
        if (!frame || frame.parent !== null || !isPage(frame.url, 'secret.html')) {
          throw new Error('Message blocked: unknown sender')
        }
        return run(value)
      })

    handle(SECRET_IPC.details, () => details)
    handle(SECRET_IPC.cancel, closeAfterReply)
    handle(SECRET_IPC.submit, (value) => {
      if (typeof value !== 'string' || value.length === 0 || value.length > 1024) {
        throw new Error('Message blocked: invalid value')
      }
      answer = value
      closeAfterReply()
    })

    signal.addEventListener('abort', close)
    window.on('closed', () => {
      signal.removeEventListener('abort', close)
      resolve(signal.aborted ? null : answer)
    })
    window.once('ready-to-show', () => window.show())
    // A failed load also closes the window, so the caller never waits forever.
    window.loadURL(pageUrl('secret.html')).catch(close)
  })
}
