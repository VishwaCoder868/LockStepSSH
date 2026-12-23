import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { isPage } from './window'

/**
 * Registers one message from the main UI. Every message passes two checks before `run`:
 * 1. It came from the top frame of our own page.
 * 2. `parse` accepted the arguments. It must throw if anything is wrong.
 */
export function handle<Input, Output>(
  channel: string,
  parse: (args: unknown[]) => Input,
  run: (input: Input, window: BrowserWindow) => Output | Promise<Output>
): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    const frame = event.senderFrame
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || !frame || frame.parent !== null || !isPage(frame.url, 'index.html')) {
      throw new Error('Message blocked: unknown sender')
    }
    return run(parse(args), window)
  })
}

/** Sends an event to the main UI, if its window still exists. */
export function sendTo(window: BrowserWindow, channel: string, ...values: unknown[]): void {
  if (!window.isDestroyed()) window.webContents.send(channel, ...values)
}
