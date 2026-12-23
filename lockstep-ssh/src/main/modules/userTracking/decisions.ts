// The three small decisions of the detector. The rest of the detector is built on them.
// The tests use real process lists from our two test servers: npm test

import { descendantsOf, type Process } from './processes'

/**
 * Which programs are in front on this terminal?
 *
 * Example: you run `nano` in bash. Both are on pts/0, but only nano is in front,
 * because its group is the group that gets the keyboard.
 */
export function frontProcesses(tty: string, processes: Process[]): Process[] {
  return processes.filter((process) => process.tty === tty && process.group === process.frontGroup)
}

const SHELLS = ['bash', 'sh', 'dash', 'zsh', 'fish']

/**
 * Is this program a shell?
 *
 * `sudo ls` also runs as root for a moment, but `ls` is not a shell.
 * We follow the user only into a shell.
 */
export function isShell(process: Process): boolean {
  return SHELLS.includes(process.name)
}

/**
 * sudo starts its command on a NEW terminal. Which one? null if there is none,
 * for example while sudo waits for the password.
 */
export function newTerminalOf(sudo: Process, processes: Process[]): string | null {
  const moved = descendantsOf(sudo, processes).find(
    (process) => process.tty !== '?' && process.tty !== sudo.tty
  )
  return moved?.tty ?? null
}
