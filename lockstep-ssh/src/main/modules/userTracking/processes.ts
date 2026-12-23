/** One line of `ps`: one running program on the server. */
export interface Process {
  pid: number
  /** The program that started this one. */
  parentPid: number
  /** Programs started by one command form a group. */
  group: number
  /** The group that is in front on this terminal: the one that gets the keyboard. */
  frontGroup: number
  /** The terminal, for example "pts/0". "?" means no terminal. */
  tty: string
  user: string
  /** The program name, for example "bash". */
  name: string
}

export const PS_COMMAND = 'LC_ALL=C ps -e -o pid=,ppid=,pgid=,tpgid=,tty=,user:64=,comm='

export function parseProcesses(output: string): Process[] {
  const processes: Process[] = []
  for (const line of output.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(-?\d+)\s+(-?\d+)\s+(\S+)\s+(\S+)\s+(.+?)\s*$/.exec(line)
    if (!match) continue
    const [, pid, parentPid, group, frontGroup, tty, user, name] = match
    processes.push({
      pid: Number(pid),
      parentPid: Number(parentPid),
      group: Number(group),
      frontGroup: Number(frontGroup),
      tty,
      user,
      name
    })
  }
  return processes
}

/** Every program started by `ancestor`, directly or through other programs. Closest first. */
export function descendantsOf(ancestor: Process, processes: Process[]): Process[] {
  const found: Process[] = []
  const queue = [ancestor.pid]
  while (queue.length > 0) {
    const pid = queue.shift()
    for (const process of processes) {
      if (process.parentPid === pid && !found.includes(process)) {
        found.push(process)
        queue.push(process.pid)
      }
    }
  }
  return found
}
