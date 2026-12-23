import { useEffect, useRef } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useSession } from '@/lib/session'
import { terminalTheme } from './terminalTheme'

/**
 * WebGL draws faster. If it is missing or breaks, xterm.js uses normal HTML instead.
 * Returns a function that turns it off.
 */
function enableFastDrawing(terminal: Terminal): () => void {
  try {
    const webgl = new WebglAddon()
    let on = true
    const turnOff = (): void => {
      if (on) webgl.dispose()
      on = false
    }
    webgl.onContextLoss(turnOff)
    terminal.loadAddon(webgl)
    return turnOff
  } catch {
    return () => {} // the HTML renderer is already active
  }
}

interface Props {
  /** False while another tab is on the screen. */
  visible: boolean
}

export function TerminalView({ visible }: Props): React.JSX.Element {
  const session = useSession()
  const container = useRef<HTMLDivElement>(null)
  const shown = useRef<Terminal | null>(null)

  useEffect(() => {
    const element = container.current!
    const terminal = new Terminal({
      cursorBlink: true,
      fontFamily: "'Ubuntu Sans Mono Variable', 'Cascadia Mono', Consolas, monospace",
      fontSize: 15,
      scrollback: 5000,
      theme: terminalTheme
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(element)
    shown.current = terminal
    fit.fit()

    // Ctrl+C must stop programs, so copy is Ctrl+Shift+C, as in the Ubuntu terminal.
    // Paste (Ctrl+Shift+V) already works without extra code.
    terminal.attachCustomKeyEventHandler((event) => {
      if (event.ctrlKey && event.shiftKey && event.code === 'KeyC') {
        event.preventDefault()
        if (event.type === 'keydown' && terminal.hasSelection()) {
          window.lockstep.terminal.copyText(terminal.getSelection())
        }
        return false
      }
      return true
    })

    // Server -> screen. After drawing, report it, so the backend can send more.
    const stopListening = window.lockstep.terminal.onData(session, (data) => {
      terminal.write(data, () => window.lockstep.terminal.shown(session, data.length))
    })

    // Keyboard -> server. onData gives normal text, onBinary gives raw bytes (some mouse events).
    const encoder = new TextEncoder()
    terminal.onData((text) => window.lockstep.terminal.write(session, encoder.encode(text)))
    terminal.onBinary((bytes) =>
      window.lockstep.terminal.write(
        session,
        Uint8Array.from(bytes, (char) => char.charCodeAt(0))
      )
    )

    // Window size -> terminal size -> server.
    terminal.onResize(({ cols, rows }) => window.lockstep.terminal.resize(session, { cols, rows }))
    const observer = new ResizeObserver(() => {
      // A hidden terminal has no height. Keep its old size, so running programs are not disturbed.
      if (element.clientHeight >= 24) fit.fit()
    })
    observer.observe(element)

    window.lockstep.terminal.start(session, { cols: terminal.cols, rows: terminal.rows })

    return () => {
      observer.disconnect()
      stopListening()
      shown.current = null
      terminal.dispose()
    }
  }, [session])

  // Only the visible terminal uses the graphics card. This must run after the effect above.
  useEffect(() => {
    const terminal = shown.current
    if (!visible || !terminal) return
    const turnOff = enableFastDrawing(terminal)
    terminal.focus()
    return turnOff
  }, [visible, session])

  // The space around it must be on an outer element: fit() counts the padding of `container` as free.
  return (
    <div className="min-h-0 flex-1 overflow-hidden py-2 pl-3">
      <div ref={container} className="h-full" />
    </div>
  )
}
