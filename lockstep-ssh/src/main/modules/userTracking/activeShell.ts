import type { SwitchMethod } from '@contracts/userTracking'
import type { Process } from './processes'
import { frontProcesses, isShell, newTerminalOf } from './decisions'

const isSwitcher = (process: Process): boolean => process.name === 'sudo' || process.name === 'su'

/**
 * Finds the shell that the user is typing into right now.
 *
 * Returns null if another program is in front (nano, top, a password question...).
 * That means "no news": the user is still whoever they were before.
 */
export function findActiveShell(loginShell: Process, processes: Process[]): Process | null {
  let tty = loginShell.tty
  // Each round follows one sudo into its new terminal. The limit is only for safety.
  for (let round = 0; round < 20; round++) {
    const front = frontProcesses(tty, processes)
    const switcher = front.find(isSwitcher)
    const next = switcher ? newTerminalOf(switcher, processes) : null
    if (next === null) return front.find(isShell) ?? null
    tty = next
  }
  return null
}

/**
 * How did the user get from the login shell to `shell`? We walk up from parent to parent.
 * With `sudo su -` both are used. The first one counts, because it asked for the password.
 */
export function switchMethod(
  shell: Process,
  loginShell: Process,
  processes: Process[]
): SwitchMethod | null {
  let method: SwitchMethod | null = null
  let current: Process | undefined = shell
  for (let step = 0; current && current.pid !== loginShell.pid && step < 100; step++) {
    if (current.name === 'sudo' || current.name === 'su') method = current.name
    const { parentPid } = current
    current = processes.find((process) => process.pid === parentPid)
  }
  return method
}
