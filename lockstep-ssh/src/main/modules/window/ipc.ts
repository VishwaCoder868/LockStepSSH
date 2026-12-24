import type { BrowserWindow } from 'electron'
import { WINDOW } from '@contracts/window'
import { handle, sendTo } from '../../core/ipc'
import { noArguments } from '../../core/validation'

export function registerWindowIpc(): void {
  handle(WINDOW.minimize, noArguments, (_input, window) => window.minimize())
  handle(WINDOW.toggleMaximize, noArguments, (_input, window) =>
    window.isMaximized() ? window.unmaximize() : window.maximize()
  )
  handle(WINDOW.isMaximized, noArguments, (_input, window) => window.isMaximized())
  handle(WINDOW.close, noArguments, (_input, window) => {
    setImmediate(() => window.close()) // after the reply is sent
  })
}

/** The user can also maximize without our button, for example with a double click. */
export function reportMaximized(window: BrowserWindow): void {
  window.on('maximize', () => sendTo(window, WINDOW.maximizedChanged, true))
  window.on('unmaximize', () => sendTo(window, WINDOW.maximizedChanged, false))
}
