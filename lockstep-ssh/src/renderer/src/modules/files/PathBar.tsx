import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/gnome/Icon'
import { join } from './format'

interface Props {
  path: string
  onGo: (path: string) => void
  onProblem: (message: string) => void
}

/** The folder path as buttons. Click the empty part, or press Ctrl+L, to type a path. */
export function PathBar({ path, onGo, onProblem }: Props): React.JSX.Element {
  const [typed, setTyped] = useState<string | null>(null)
  const crumbs = useRef<HTMLDivElement>(null)

  // The current folder is at the end, so it must stay visible.
  useEffect(() => {
    if (crumbs.current) crumbs.current.scrollLeft = crumbs.current.scrollWidth
  }, [path, typed])

  if (typed !== null) {
    return (
      <form
        className="min-w-0 flex-1"
        onSubmit={(event) => {
          event.preventDefault()
          if (!typed.startsWith('/')) return onProblem('Type a full path that starts with /')
          setTyped(null)
          onGo(typed)
        }}
      >
        <input
          aria-label="Folder path"
          className="h-[34px] w-full rounded-control bg-secondary px-2.5 select-text"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => setTyped(null)}
          onKeyDown={(event) => event.key === 'Escape' && setTyped(null)}
          spellCheck={false}
          autoFocus
        />
      </form>
    )
  }

  const names = path.split('/').filter(Boolean)
  const parts = names.map((name, index) => ({
    name,
    path: names.slice(0, index + 1).reduce(join, '/')
  }))

  return (
    <div
      ref={crumbs}
      data-path={path}
      className="flex h-[34px] min-w-0 flex-1 items-center overflow-x-auto rounded-control bg-secondary px-[3px] [scrollbar-width:none]"
      onClick={(event) => event.target === event.currentTarget && setTyped(path)}
    >
      <Crumb current={parts.length === 0} onClick={() => onGo('/')}>
        <Icon name="server" />/
      </Crumb>
      {parts.map((part, index) => (
        <div key={part.path} className="flex items-center">
          <Icon name="next" className="size-3 opacity-50" />
          <Crumb current={index === parts.length - 1} onClick={() => onGo(part.path)}>
            {part.name}
          </Crumb>
        </div>
      ))}
      <button
        type="button"
        data-edit-path
        aria-label="Type a path"
        className="h-7 min-w-4 flex-1 rounded-[6px]"
        onClick={() => setTyped(path)}
      />
    </div>
  )
}

interface CrumbProps {
  current: boolean
  onClick: () => void
  children: React.ReactNode
}

function Crumb({ current, onClick, children }: CrumbProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current || undefined}
      className="flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] px-2 whitespace-nowrap transition-colors duration-200 hover:bg-accent active:bg-pressed aria-[current]:font-bold"
    >
      {children}
    </button>
  )
}
