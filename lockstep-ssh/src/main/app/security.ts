import { app, dialog } from 'electron'
import { is } from '@electron-toolkit/utils'

/** Safety rules for every window and page. Call this once, before the app is ready. */
export function applySecurityRules(): void {
  // Turn the sandbox on for every window, even if one forgets to ask for it.
  app.enableSandbox()

  // Privacy: Chromium must never talk to the internet, not even to Google. It can find no address.
  // SSH does not use Chromium, so it still works. Development needs the local Vite server.
  app.commandLine.appendSwitch(
    'host-resolver-rules',
    is.dev ? 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' : 'MAP * ~NOTFOUND'
  )

  // These rules apply to every page the app ever opens.
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' })) // no popups
    contents.on('will-navigate', (event) => event.preventDefault()) // no leaving our page
    // The page says it has unsaved text. Ask before closing it.
    contents.on('will-prevent-unload', (event) => {
      const answer = dialog.showMessageBoxSync({
        type: 'warning',
        title: 'Unsaved changes',
        message: 'Close without saving?',
        detail: 'Your changes to the open file will be lost.',
        buttons: ['Cancel', 'Close without saving'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
      if (answer === 1) event.preventDefault() // here this means: close anyway
    })
    contents.on('will-attach-webview', (event) => event.preventDefault()) // no embedded sites
  })

  // Camera, location, notifications and so on: no window needs any of them.
  app.on('session-created', (session) => {
    session.setSpellCheckerEnabled(false) // it downloads its word list from Google
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    session.setPermissionCheckHandler(() => false)
  })
}
