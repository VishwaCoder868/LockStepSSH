import { BrowserWindow } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { is } from '@electron-toolkit/utils'
import icon from '../../../resources/icon.png?asset'

type Page = 'index.html' | 'secret.html'

/** In development pages come from the Vite server. In the built app they are local files. */
export function pageUrl(page: Page): string {
  const devUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined
  return devUrl
    ? new URL(page === 'index.html' ? '/' : `/${page}`, devUrl).href
    : pathToFileURL(join(__dirname, '../renderer', page)).href
}

/** True only if `url` is exactly this page of our app. Any other address is not trusted. */
export function isPage(url: string, page: Page): boolean {
  try {
    const actual = new URL(url)
    const expected = new URL(pageUrl(page))
    return actual.origin === expected.origin && actual.pathname === expected.pathname
  } catch {
    return false
  }
}

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'Lockstep SSH',
    width: 1200,
    height: 800,
    minWidth: 860,
    minHeight: 520,
    frame: false, // our own GNOME title bar replaces the system one
    backgroundColor: '#2c2c2c', // same as --window, so there is no white flash
    show: false,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true, // the page cannot touch the preload's variables
      nodeIntegration: false, // the page has no Node.js (no files, no processes)
      sandbox: true, // the operating system also limits the page's process
      spellcheck: false // it downloads its word list from Google
    }
  })

  window.on('ready-to-show', () => window.show())
  window.loadURL(pageUrl('index.html'))
  return window
}
