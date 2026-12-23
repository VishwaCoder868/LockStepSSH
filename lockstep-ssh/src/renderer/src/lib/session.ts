import { createContext, useContext } from 'react'

/**
 * The session ID of the tab around this component. Every message about a server needs it,
 * so an action can never reach the server of another tab.
 */
export const SessionContext = createContext('')

export function useSession(): string {
  const session = useContext(SessionContext)
  if (!session) throw new Error('This component must be inside a server tab')
  return session
}
