// The backend never trusts what the UI sends. Every message is checked before it is used.
// Here are the common checks. Each module has its own special checks in its ipc.ts.

/** Never put the received value in this message: it could be a secret. */
export const blocked = (what: string): Error => new Error(`Message blocked: invalid ${what}`)

export const isWholeNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

/** The biggest text or paste we accept in one message. */
export const MAX_INPUT_BYTES = 8 * 1024 * 1024

export function noArguments(args: unknown[]): void {
  if (args.length > 0) throw blocked('arguments')
}

export function text(args: unknown[]): string {
  const [value] = args
  if (typeof value !== 'string' || value.length > MAX_INPUT_BYTES) throw blocked('text')
  return value
}

/** The ID of a saved server or folder. */
export function savedId(args: unknown[]): number {
  const [id] = args
  if (!isWholeNumber(id, 1, Number.MAX_SAFE_INTEGER)) throw blocked('ID')
  return id
}

export interface InSession<T> {
  sessionId: string
  input: T
}

/** For messages about one open server: the first argument is the session ID. */
export function inSession<T>(parse: (args: unknown[]) => T): (args: unknown[]) => InSession<T> {
  return ([sessionId, ...rest]) => {
    if (
      typeof sessionId !== 'string' ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(sessionId)
    ) {
      throw blocked('session')
    }
    return { sessionId, input: parse(rest) }
  }
}
