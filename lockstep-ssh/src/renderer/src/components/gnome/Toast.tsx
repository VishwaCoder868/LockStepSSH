import { useEffect, useRef } from 'react'
import { IconButton } from './IconButton'

interface Props {
  message: string
  onClose: () => void
}

/** A short message at the bottom. It goes away by itself. Use a new `key` for each message. */
export function Toast({ message, onClose }: Props): React.JSX.Element {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const timer = setTimeout(() => close.current(), 7000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      role="alert"
      className="fixed bottom-6 left-1/2 z-30 flex min-h-[46px] max-w-[min(36rem,90vw)] -translate-x-1/2 items-center gap-2 rounded-[23px] bg-popover py-1.5 pr-1.5 pl-5 shadow-[0_0_0_1px_rgb(0_0_0/30%),0_4px_14px_rgb(0_0_0/40%)]"
    >
      <p className="min-w-0 break-words select-text">{message}</p>
      <IconButton icon="close" label="Close message" className="rounded-full" onClick={onClose} />
    </div>
  )
}
