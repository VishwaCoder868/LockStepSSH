import { UserError } from '../../core/errors'

export const cancelled = (): UserError => new UserError('Connection cancelled.')

/** Turns technical errors into simple sentences. */
export function describeError(error: unknown): string {
  if (error instanceof UserError) return error.message

  const { code, message } = error as { code?: unknown; message?: string }
  switch (code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'Server name not found. Check the address and your network.'
    case 'ECONNREFUSED':
      return 'The server refused the connection. Check the port, and that SSH is running.'
    case 'ETIMEDOUT':
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return 'The server did not answer. Check the address and your network.'
    case 'ECONNRESET':
    case 'EPIPE':
      return 'The connection was lost.'
  }
  return `Connection failed: ${message ?? 'unknown error'}`
}
