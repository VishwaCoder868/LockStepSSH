import { useCallback, useEffect, useRef, useState } from 'react'
import type { SavedServer } from '@contracts/servers'
import { useSession } from '@/lib/session'

export type ConnectionState =
  | { phase: 'connecting' }
  | { phase: 'connected'; server: SavedServer }
  /** Not connected. `problem` says why. */
  | { phase: 'failed'; problem: string }
  /** The connection is gone, but the page stays open to rescue unsaved text. */
  | { phase: 'lost'; problem: string }

interface Connection {
  state: ConnectionState
  retry: () => void
  cancel: () => void
  /** Leaves the page that stayed open after a lost connection. */
  leaveLost: () => void
}

/** Connects this tab to its server. Closing the tab also closes the connection. */
export function useConnection(serverId: number, hasUnsaved: () => boolean): Connection {
  const session = useSession()
  const [state, setState] = useState<ConnectionState>({ phase: 'connecting' })
  const attempt = useRef(0)
  const hasUnsavedNow = useRef(hasUnsaved)
  useEffect(() => {
    hasUnsavedNow.current = hasUnsaved
  })

  const connect = useCallback(async () => {
    const current = ++attempt.current
    // The password is not here. The backend asks for it in its own window.
    const result = await window.lockstep.connection
      .connect(session, serverId)
      .catch(() => ({ ok: false as const, message: 'The connection did not start. Try again.' }))
    if (current !== attempt.current) return
    setState(
      result.ok
        ? { phase: 'connected', server: result.server }
        : { phase: 'failed', problem: result.message }
    )
  }, [session, serverId])

  useEffect(() => {
    const { onLost, disconnect } = window.lockstep.connection
    const stopListening = onLost(session, (problem) =>
      setState({ phase: hasUnsavedNow.current() ? 'lost' : 'failed', problem })
    )
    connect()
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter: we want its newest value
      attempt.current++ // an answer that comes later does not count
      stopListening()
      disconnect(session)
    }
  }, [session, connect])

  return {
    state,
    retry: () => {
      setState({ phase: 'connecting' })
      connect()
    },
    cancel: () => {
      attempt.current++
      window.lockstep.connection.disconnect(session)
      setState({ phase: 'failed', problem: 'Connection cancelled.' })
    },
    leaveLost: () => setState((old) => (old.phase === 'lost' ? { ...old, phase: 'failed' } : old))
  }
}
