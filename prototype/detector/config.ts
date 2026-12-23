// Reads the command line and finds the test password. Already complete.
// Example: node part1-shell.ts nopass 2201
import { readFileSync } from 'node:fs'

const [username, portText] = process.argv.slice(2)
if (!username || !portText) {
  console.error('Usage: node part1-shell.ts <user> <port>   (example: nopass 2201)')
  process.exit(1)
}

const usersFile = new URL('../../test-servers/users.txt', import.meta.url)
const line = readFileSync(usersFile, 'utf8')
  .split('\n')
  .find((l) => l.startsWith(username + ':'))
if (!line) {
  console.error(`User "${username}" is not in test-servers/users.txt`)
  process.exit(1)
}

// Test servers only: there is no host key check here. The real app must have one.
export const server = {
  host: '127.0.0.1',
  port: Number(portText),
  username,
  password: line.slice(username.length + 1).trim(),
}
