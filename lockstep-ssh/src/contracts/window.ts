// The window buttons. We draw them ourselves, because the window has no system title bar.

export const WINDOW = {
  minimize: 'window:minimize',
  toggleMaximize: 'window:toggle-maximize',
  close: 'window:close',
  isMaximized: 'window:is-maximized',
  /** Backend -> UI */
  maximizedChanged: 'window:maximized'
} as const

export interface WindowApi {
  minimize(): Promise<void>
  toggleMaximize(): Promise<void>
  /** Closes the window. The backend still asks first if there is unsaved text. */
  close(): Promise<void>
  isMaximized(): Promise<boolean>
  /** Returns a function that stops listening. */
  onMaximizedChange(listener: (maximized: boolean) => void): () => void
}
