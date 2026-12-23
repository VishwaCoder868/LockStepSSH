import { open } from 'fs/promises'
import { utils, type ParsedKey } from 'ssh2'
import { UserError } from '../../core/errors'
import { cancelled } from './errors'

const MAX_KEY_SIZE = 64 * 1024
const MAX_ATTEMPTS = 3

async function readKeyFile(path: string): Promise<Buffer> {
  try {
    const file = await open(path, 'r')
    try {
      const { size } = await file.stat()
      if (size > MAX_KEY_SIZE) throw new UserError('This file is too big to be a private key.')
      return await file.readFile()
    } finally {
      await file.close()
    }
  } catch (error) {
    if (error instanceof UserError) throw error
    throw new UserError('Cannot read the key file. Check that it exists and you can open it.')
  }
}

/** Reads a private key. Asks for its passphrase only if the key has one. */
export async function loadPrivateKey(
  path: string,
  askPassphrase: (problem?: string) => Promise<string | null>
): Promise<ParsedKey> {
  const data = await readKeyFile(path)

  let key = utils.parseKey(data)
  if (key instanceof Error && /no passphrase given/i.test(key.message)) {
    for (let attempt = 1; key instanceof Error && attempt <= MAX_ATTEMPTS; attempt++) {
      const passphrase = await askPassphrase(
        attempt > 1 ? 'Wrong passphrase. Try again.' : undefined
      )
      if (passphrase === null) throw cancelled()
      key = utils.parseKey(data, passphrase)
    }
    if (key instanceof Error) throw new UserError('Could not unlock the key: wrong passphrase.')
  }

  // Some files hold more than one key. SSH uses the first.
  const first = Array.isArray(key) ? key[0] : key
  if (!first || first instanceof Error) throw new UserError('This file is not a supported SSH key.')
  if (!first.isPrivateKey()) {
    throw new UserError('This is a public key. Choose the private key (the file without .pub).')
  }
  return first
}
