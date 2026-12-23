import { useEffect, useRef, useState } from 'react'
import type { OpenedFile } from '@contracts/files'
import { Banner } from '@/components/gnome/Banner'
import { IconButton } from '@/components/gnome/IconButton'
import { Button } from '@/components/ui/button'
import { confirm } from '@/lib/confirm'
import { useSession } from '@/lib/session'
import { nameOf, parentOf } from './format'
import { languageFor, languageName, monaco } from './monaco'

interface Props {
  file: OpenedFile
  /** The user who saves the file. */
  user: string
  /** False after the connection is lost. */
  canSave: boolean
  onDirtyChange: (dirty: boolean) => void
  onClose: () => void
}

/** Shows one file. Use a new `key` for each file, so every file starts fresh. */
export function Editor({ file, user, canSave, onDirtyChange, onClose }: Props): React.JSX.Element {
  const session = useSession()
  const container = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const version = useRef(file.version)
  const savedState = useRef(0)
  const saveNow = useRef(() => {})
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState({ message: '', user })
  // After a switch to another user, an old "Permission denied" is no longer true.
  const error = problem.user === user ? problem.message : ''
  const setError = (message: string): void => setProblem({ message, user })
  const [language, setLanguage] = useState('')
  const [cursor, setCursor] = useState({ lineNumber: 1, column: 1 })

  useEffect(() => {
    const model = monaco.editor.createModel(
      file.text,
      languageFor(file.path),
      // Two servers can have the same path, so the session is part of the address.
      monaco.Uri.from({ scheme: 'file', authority: session, path: file.path })
    )
    savedState.current = model.getAlternativeVersionId()
    model.onDidChangeContent(() => setDirty(model.getAlternativeVersionId() !== savedState.current))

    const view = monaco.editor.create(container.current!, {
      model,
      theme: 'gnome-dark',
      fontFamily: "'Ubuntu Sans Mono Variable', 'Cascadia Mono', Consolas, monospace",
      automaticLayout: true,
      fontSize: 14,
      minimap: { enabled: false },
      scrollBeyondLastLine: false
    })
    view.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveNow.current())
    view.onDidChangeCursorPosition(({ position }) => setCursor(position))
    setLanguage(languageName(model.getLanguageId()))
    view.focus()
    editor.current = view

    return () => {
      view.dispose()
      model.dispose()
    }
  }, [file, session])

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  async function save(): Promise<void> {
    const model = editor.current?.getModel()
    if (!model || saving || !canSave) return
    const text = model.getValue(undefined, true) // true: keep the file's BOM mark if it has one
    const state = model.getAlternativeVersionId()

    setSaving(true)
    setError('')
    try {
      const request = { path: file.path, text }
      let result = await window.lockstep.files.save(session, {
        ...request,
        version: version.current
      })
      if (!result.ok && result.problem === 'changed') {
        const saveAnyway = await confirm({
          title: 'Save Anyway?',
          body: `${result.message} Your version will replace it.`,
          action: 'Save',
          destructive: true
        })
        if (!saveAnyway) return setError('Not saved.')
        result = await window.lockstep.files.save(session, { ...request, version: null })
      }
      if (!result.ok) return setError(result.message)

      version.current = result.value
      savedState.current = state
      // The user may have typed more while we were saving.
      if (!model.isDisposed()) setDirty(model.getAlternativeVersionId() !== state)
    } catch {
      setError('Not saved: this text is too big.')
    } finally {
      setSaving(false)
    }
  }
  useEffect(() => {
    saveNow.current = save
  })

  return (
    <section aria-label="Editor" className="flex h-full flex-col bg-view">
      <div className="flex h-[46px] shrink-0 items-center gap-1.5 bg-background px-1.5 shadow-[inset_0_-1px_var(--shade)]">
        <Button
          variant={dirty ? 'suggested' : 'default'}
          onClick={save}
          disabled={!dirty || saving || !canSave}
        >
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <div className="min-w-0 flex-1 text-center leading-tight">
          <h2 className="truncate font-bold">
            {dirty && <span aria-label="Not saved">• </span>}
            {nameOf(file.path)}
          </h2>
          <p className="truncate text-[12px] text-muted-foreground">{parentOf(file.path)}</p>
        </div>
        <IconButton icon="close" label="Close file" onClick={onClose} />
      </div>
      {error && <Banner tone="problem">{error}</Banner>}
      <div ref={container} className="min-h-0 flex-1" />
      <div className="flex h-7 shrink-0 items-center justify-end gap-5 bg-background px-3 text-[12.5px] text-muted-foreground shadow-[inset_0_1px_var(--shade)]">
        <span>{language}</span>
        <span className="tabular-nums">
          Ln {cursor.lineNumber}, Col {cursor.column}
        </span>
      </div>
    </section>
  )
}
