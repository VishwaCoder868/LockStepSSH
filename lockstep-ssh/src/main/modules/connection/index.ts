// Connection module: reach a server, check its identity, log in.
export { connectToServer } from './connectToServer'
export { addressOf, forgetHostKey, type HostKeyStore } from './hostKeys'
export { cancelled, describeError } from './errors'
export { registerConnectionIpc } from './ipc'
