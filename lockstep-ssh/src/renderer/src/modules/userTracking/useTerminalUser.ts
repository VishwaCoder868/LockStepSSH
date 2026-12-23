import { useEffect, useState } from 'react'
import type { TerminalUser } from '@contracts/userTracking'
import { useSession } from '@/lib/session'

/** Which user is the terminal running as? It is a hint for the UI, not a proof. */
export function useTerminalUser(loginUser: string): TerminalUser {
  const session = useSession()
  const [terminal, setTerminal] = useState<TerminalUser>({
    user: loginUser,
    method: null,
    problem: null
  })
  useEffect(() => window.lockstep.userTracking.onChange(session, setTerminal), [session])
  return terminal
}
