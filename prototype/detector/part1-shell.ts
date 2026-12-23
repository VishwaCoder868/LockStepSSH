// PART 1: connect to the server and open a terminal that we can find later.
// Write the three TODOs. Run: node part1-shell.ts nopass 2201
import { randomUUID } from 'node:crypto'
import { Client, type ClientChannel } from 'ssh2'
import { server } from './config.ts'

const conn = new Client()

// Our secret label. The remote shell carries it, so part 2 can find that shell.
const lockstepId = randomUUID()

conn.on('ready', () => {
  // TODO 1: open a shell on `conn`.
  //   conn.shell(windowOptions, otherOptions, callback)
  //   - windowOptions: { term, cols, rows }  (use 'xterm-256color' and the size of process.stdout)
  //   - otherOptions:  { env: { ... } }      (send lockstepId as LC_LOCKSTEP_ID)
  //   - callback:      (err, stream) => ...  (on err: throw it. Otherwise: attachTerminal(stream))
})

function attachTerminal(stream: ClientChannel) {
  // Raw mode: send every key at once, and let the remote side show it.
  if (process.stdin.isTTY) process.stdin.setRawMode(true)

  // TODO 2: connect the two directions with .pipe()
  //   - keyboard (process.stdin) -> stream
  //   - stream -> screen (process.stdout)

  // TODO 3: when the stream emits 'close', turn raw mode off,
  //   end the connection with conn.end(), and call process.exit().
}

conn.on('error', (err) => {
  console.error('SSH error:', err.message)
  process.exit(1)
})

conn.connect(server)
