import { useEffect, useState } from 'react'
import type { FileUser } from '@contracts/privilege'
import { useSession } from '@/lib/session'

interface State extends FileUser {
  /** Tries again to get access as the terminal's user. */
  unlock: () => void
}

/** Which user do the files and the editor work as? The backend decides, we only show it. */
export function useFileUser(loginUser: string): State {
  const session = useSession()
  const [state, setState] = useState<FileUser>({
    user: loginUser,
    wanted: null,
    opening: false,
    problem: ''
  })
  useEffect(() => window.lockstep.privilege.onChange(session, setState), [session])
  return { ...state, unlock: () => void window.lockstep.privilege.unlock(session) }
}
