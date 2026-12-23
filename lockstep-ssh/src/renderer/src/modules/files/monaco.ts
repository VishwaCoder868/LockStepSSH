// Monaco from our own files, never from the internet.
// We take the editor and the syntax colours, but not the big TypeScript/CSS/HTML services.
import * as monaco from 'monaco-editor/editor.js'
import 'monaco-editor/features/register.all.js'
import 'monaco-editor/languages/definitions/register.all.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

// The colours of the GNOME Text Editor (dark).
monaco.editor.defineTheme('gnome-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '9a9996', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'ffa348' },
    { token: 'string', foreground: '8ff0a4' },
    { token: 'number', foreground: 'dc8add' },
    { token: 'variable', foreground: '99c1f1' },
    { token: 'type', foreground: '78aeed' }
  ],
  colors: {
    'editor.background': '#1d1d1d',
    'editor.foreground': '#f7f7f7',
    'editor.lineHighlightBackground': '#ffffff0a',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#3584e466',
    'editorLineNumber.foreground': '#ffffff59',
    'editorLineNumber.activeForeground': '#ffffffb0',
    'editorCursor.foreground': '#ffffff',
    'editorWidget.background': '#3e3e3e',
    focusBorder: '#3584e4'
  }
})

/** For example 'shell' -> 'Shell'. */
export function languageName(id: string): string {
  if (id === 'plaintext') return 'Plain Text'
  return monaco.languages.getLanguages().find((item) => item.id === id)?.aliases?.[0] ?? id
}

/** Monaco has no colours for JSON without its big service, and JavaScript colours fit. */
export function languageFor(path: string): string | undefined {
  return /\.jsonc?$/i.test(path) ? 'javascript' : undefined // undefined: decide by file name
}

export { monaco }
