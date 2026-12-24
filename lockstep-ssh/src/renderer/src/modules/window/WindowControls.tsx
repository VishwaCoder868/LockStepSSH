import { useEffect, useState } from 'react'
import { Icon } from '@/components/gnome/Icon'
import type { IconName } from '@/components/gnome/iconPaths'

/** Minimize, maximize and close, as round GNOME buttons. */
export function WindowControls(): React.JSX.Element {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    // GNOME may open a big window already maximized, so ask for the state at the start.
    window.lockstep.window.isMaximized().then(setMaximized)
    return window.lockstep.window.onMaximizedChange(setMaximized)
  }, [])

  const { minimize, toggleMaximize, close } = window.lockstep.window
  return (
    <div className="flex">
      <Control icon="minimize" label="Minimize" onClick={minimize} />
      <Control
        icon={maximized ? 'restore' : 'maximize'}
        label={maximized ? 'Restore' : 'Maximize'}
        onClick={toggleMaximize}
      />
      <Control icon="close" label="Close" onClick={close} />
    </div>
  )
}

interface ControlProps {
  icon: IconName
  label: string
  onClick: () => void
}

function Control({ icon, label, onClick }: ControlProps): React.JSX.Element {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      onClick={() => onClick()}
      className="group p-[5px]"
    >
      <span className="grid size-6 place-items-center rounded-full bg-secondary transition-colors duration-200 group-hover:bg-secondary-hover group-active:bg-[rgb(247_247_247/30%)]">
        <Icon name={icon} />
      </span>
    </button>
  )
}
