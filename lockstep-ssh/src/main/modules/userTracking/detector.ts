import type { Client, ClientChannel } from 'ssh2'
import type { TerminalUser } from '@contracts/userTracking'
import { findActiveShell, switchMethod } from './activeShell'
import { parseProcesses, PS_COMMAND, type Process } from './processes'

const POLL_MS = 1500
const MAX_FIND_ATTEMPTS = 5

const END_OF_LABELS = '\x1d'
const END_OF_ANSWER = '\x1e'

/**
 * A small loop on the server. We send one line, and it answers once:
 *   "find" -> where our label is, then the process list
 *   "look" -> only the process list
 * It ends by itself when the channel closes, because `read` then fails.
 */
function serverLoop(terminalId: string): string {
  const find = `echo "parent $PPID"; grep -lsF "LC_LOCKSTEP_ID=${terminalId}" /proc/[0-9]*/environ`
  const answer = `[ "$request" = find ] && { ${find}; }; printf "\\035"; ${PS_COMMAND}; printf "\\036"`
  return `exec /bin/sh -c 'while read -r request; do ${answer}; done'`
}

/** Finds the shell of our terminal in the process list. */
export function findLoginShell(labels: string, processes: Process[]): Process | null {
  // Best way: processes that carry our label. Programs started by the shell carry it too,
  // so we take the one whose parent does not have it.
  const labelled = new Set([...labels.matchAll(/^\/proc\/(\d+)\//gm)].map(([, pid]) => Number(pid)))
  const byLabel = processes.find(
    (process) =>
      labelled.has(process.pid) && !labelled.has(process.parentPid) && process.tty !== '?'
  )
  if (byLabel) return byLabel

  // Some servers do not accept our label. But all channels of one connection have the same
  // parent, so our shell is the one next to this loop that has a terminal.
  const parent = Number(/^parent (\d+)$/m.exec(labels)?.[1])
  return processes.find((process) => process.parentPid === parent && process.tty !== '?') ?? null
}

/**
 * Watches which user the terminal is running as, and reports every change.
 *
 * This is only a hint for the UI. It proves nothing and gives no access:
 * the privilege module checks the user again before any file is touched.
 */
export class UserDetector {
  private channel: ClientChannel | null = null
  private timer: NodeJS.Timeout | undefined
  private stopped = false
  private findAttempts = 0
  private loginShellPid: number | null = null
  private last = ''

  constructor(
    private readonly client: Client,
    private readonly terminalId: string,
    private readonly onChange: (user: TerminalUser) => void
  ) {}

  start(): void {
    this.client.exec(serverLoop(this.terminalId), (error, channel) => {
      if (error) return this.fail('the server does not allow it.')
      if (this.stopped) return void channel.end()
      this.channel = channel

      let received = ''
      channel.setEncoding('utf8')
      channel.on('data', (text: string) => {
        received += text
        const end = received.indexOf(END_OF_ANSWER)
        if (end === -1) return
        const answer = received.slice(0, end)
        received = ''
        this.handleAnswer(answer)
      })
      channel.stderr.resume() // not needed, but it must be read
      channel.on('close', () => this.fail('the server stopped answering.'))
      this.ask()
    })
  }

  stop(): void {
    this.stopped = true
    clearTimeout(this.timer)
    this.channel?.end()
  }

  private ask(): void {
    if (this.channel?.writable)
      this.channel.write(this.loginShellPid === null ? 'find\n' : 'look\n')
  }

  private handleAnswer(answer: string): void {
    if (this.stopped) return
    try {
      const [labels, list] = answer.split(END_OF_LABELS)
      this.look(labels, parseProcesses(list ?? ''))
    } catch (error) {
      return this.fail((error as Error).message)
    }
    // Ask again only after an answer, so a slow server never gets a queue of questions.
    if (!this.stopped) this.timer = setTimeout(() => this.ask(), POLL_MS)
  }

  private look(labels: string, processes: Process[]): void {
    const loginShell =
      this.loginShellPid === null
        ? findLoginShell(labels, processes)
        : processes.find((process) => process.pid === this.loginShellPid)
    if (!loginShell) {
      // The shell may need a moment to start.
      if (this.loginShellPid === null && ++this.findAttempts >= MAX_FIND_ATTEMPTS) {
        this.fail('the terminal was not found on the server.')
      }
      return
    }
    this.loginShellPid = loginShell.pid

    const shell = findActiveShell(loginShell, processes)
    if (!shell) return // another program is in front: no news
    this.report({
      user: shell.user,
      method: switchMethod(shell, loginShell, processes),
      problem: null
    })
  }

  private report(user: TerminalUser): void {
    const text = JSON.stringify(user)
    if (text === this.last) return
    this.last = text
    this.onChange(user)
  }

  private fail(reason: string): void {
    if (this.stopped) return
    this.stop()
    this.report({ user: null, method: null, problem: `User detection is off: ${reason}` })
  }
}
