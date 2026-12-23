import type { BrowserWindow } from 'electron'
import type { Client } from 'ssh2'
import type { FileUser } from '@contracts/privilege'
import type { SwitchMethod, TerminalUser } from '@contracts/userTracking'
import { FileService, SftpBackend, ShellBackend } from '../modules/files'
import { openShellAs, type UserShell } from '../modules/privilege'

interface Options {
  client: Client
  window: BrowserWindow
  /** The name of the server, for questions to the user. */
  server: string
  loginUser: string
  onChange: (user: FileUser) => void
}

/** What we are doing for the terminal's user, if that is not the login user. */
interface Switch {
  target: string
  method: SwitchMethod
  cancel: AbortController
  shell: UserShell | null
}

/**
 * Lets the files follow the terminal of ONE server. After `su` or `sudo` in the terminal it opens
 * a hidden shell as the same user. After `exit` it closes that shell at once.
 */
export class FileAccess {
  private readonly loginFiles: FileService
  private current: { user: string; files: FileService }
  private active: Switch | null = null

  constructor(private readonly options: Options) {
    this.loginFiles = new FileService(new SftpBackend(options.client))
    this.current = { user: options.loginUser, files: this.loginFiles }
  }

  get files(): FileService {
    return this.current.files
  }

  get user(): string {
    return this.current.user
  }

  /** The detector is only a trigger. Access always needs su or sudo to say yes. */
  follow({ user, method }: TerminalUser): void {
    if (user === this.active?.target) return
    const wasSwitched = this.active !== null
    this.leave()
    // Without a known user we go back to the login user. That is the safe side.
    if (user !== null && method !== null && user !== this.options.loginUser) {
      this.start(user, method)
    } else if (wasSwitched) {
      this.report()
    }
  }

  /** Tries again, after a wrong password or a cancel. */
  unlock(): void {
    const { active } = this
    if (!active || active.shell || !active.cancel.signal.aborted) return
    this.start(active.target, active.method)
  }

  stop(): void {
    this.leave()
  }

  private leave(): void {
    const old = this.active
    this.active = null
    this.current = { user: this.options.loginUser, files: this.loginFiles }
    old?.cancel.abort()
    old?.shell?.close()
  }

  private async start(target: string, method: SwitchMethod): Promise<void> {
    const mine: Switch = { target, method, cancel: new AbortController(), shell: null }
    this.active = mine
    this.report({ opening: true })
    try {
      const shell = await openShellAs({
        ...this.options,
        target,
        method,
        signal: mine.cancel.signal
      })
      if (this.active !== mine) return shell.close() // the user has already left
      mine.shell = shell
      this.current = { user: target, files: new FileService(new ShellBackend(shell)) }
      shell.onClose(() => this.lost(mine, `The access as ${target} has ended.`))
      this.report()
    } catch (error) {
      this.lost(mine, (error as Error).message)
    }
  }

  private lost(which: Switch, problem: string): void {
    if (this.active !== which) return // we closed it ourselves
    which.shell = null
    which.cancel.abort() // marks it as "not running", so unlock() may start again
    this.current = { user: this.options.loginUser, files: this.loginFiles }
    this.report({ problem })
  }

  private report({ opening = false, problem = '' } = {}): void {
    const { active, current } = this
    this.options.onChange({
      user: current.user,
      wanted: active && active.target !== current.user ? active.target : null,
      opening,
      problem
    })
  }
}
