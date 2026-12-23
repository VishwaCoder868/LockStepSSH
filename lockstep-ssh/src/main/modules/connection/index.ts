// Connection module: reach a server, check its identity, log in.
export { connectToServer } from './connectToServer'
export { addressOf, type HostKeyStore } from './hostKeys'
export { cancelled, describeError } from './errors'
export { registerConnectionIpc } from './ipc'
