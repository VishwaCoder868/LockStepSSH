import { useEffect, useState } from 'react'
import { Icon } from '@/components/gnome/Icon'
import { useSession } from '@/lib/session'

/** Folders that are often needed on a server. We show only the ones that exist. */
const TOP_FOLDERS = ['etc', 'opt', 'mnt', 'srv', 'www', 'var', 'home']
const WEB_FOLDER = '/var/www'

interface Props {
  path: string
  home: string
  onGo: (path: string) => void
}

/** One click to the important folders of the server. */
export function Places({ path, home, onGo }: Props): React.JSX.Element {
  const session = useSession()
  const [found, setFound] = useState<string[]>([])

  useEffect(() => {
    let current = true
    async function look(): Promise<void> {
      const top = await window.lockstep.files.list(session, '/')
      const web = await window.lockstep.files.list(session, WEB_FOLDER)
      if (!current) return
      const names = top.ok ? top.value.entries.map((entry) => entry.name) : []
      const folders = TOP_FOLDERS.filter((name) => names.includes(name)).map((name) => `/${name}`)
      setFound(web.ok ? [...folders, WEB_FOLDER] : folders)
    }
    look()
    return () => {
      current = false
    }
  }, [session])

  // The longest match is the place we are in: /var/www, not /var.
  const places = [...new Set([home, '/', ...found])]
  const inside = places
    .filter((place) => path === place || path.startsWith(place === '/' ? '/' : `${place}/`))
    .sort((a, b) => b.length - a.length)[0]

  return (
    <nav
      aria-label="Places"
      className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto bg-background px-1.5 text-[13px] shadow-[inset_0_-1px_var(--shade)] [scrollbar-width:none]"
    >
      {places.map((place) => (
        <button
          key={place}
          type="button"
          title={place}
          aria-current={place === inside || undefined}
          onClick={() => onGo(place)}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] px-2 whitespace-nowrap transition-colors duration-200 hover:bg-accent active:bg-pressed aria-[current]:bg-pressed"
        >
          {place === home && <Icon name="home" />}
          {place === home ? 'Home' : place}
        </button>
      ))}
    </nav>
  )
}
