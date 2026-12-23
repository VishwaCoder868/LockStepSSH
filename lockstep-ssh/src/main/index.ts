import { app, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'path'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { applySecurityRules } from './app/security'
import { Sessions } from './app/sessions'
import { registerWindowIpc, reportMaximized } from './app/windowControls'
import { createMainWindow } from './core/window'
import { registerConnectionIpc } from './modules/connection'
import { registerFilesIpc } from './modules/files'
import { registerPrivilegeIpc } from './modules/privilege'
import { registerServersIpc, ServerStore } from './modules/servers'
import { registerTerminalIpc } from './modules/terminal'

applySecurityRules()

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.lockstepssh.app')
  app.on('browser-window-created', (_event, window) => optimizer.watchWindowShortcuts(window))

  // No menu: its shortcuts (Ctrl+W closes the window, Ctrl+R reloads) belong to the terminal.
  Menu.setApplicationMenu(null)

  const store = openStore()
  if (!store) return app.quit()
  const sessions = new Sessions(store)

  // Each module answers its own messages from the UI.
  registerServersIpc(store)
  registerConnectionIpc(sessions)
  registerTerminalIpc(sessions.terminal)
  registerPrivilegeIpc(sessions.unlock)
  registerFilesIpc(sessions.files)
  registerWindowIpc()

  const openWindow = (): void => {
    const window = createMainWindow()
    reportMaximized(window)
    // A page that loads again has no tabs, so no connection may stay open behind it.
    window.webContents.on('did-start-loading', () => sessions.disconnectAll())
    window.on('closed', () => sessions.disconnectAll())
  }
  openWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow()
  })
})

app.on('window-all-closed', () => app.quit())

/** Opens the saved servers. If that fails, says why instead of showing an empty list. */
function openStore(): ServerStore | null {
  const path = join(app.getPath('userData'), 'servers.db')
  try {
    return new ServerStore(path)
  } catch (error) {
    dialog.showErrorBox('Cannot open the saved servers', `${path}\n\n${(error as Error).message}`)
    return null
  }
}
