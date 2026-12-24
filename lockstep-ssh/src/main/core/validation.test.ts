import { expect, test } from 'vitest'
import { inSession, MAX_INPUT_BYTES, noArguments, savedId, text } from './validation'

const SESSION = '0b7e6a52-3c1d-4f0e-9a2b-5d8c7e6f1a23'

test('a session message needs a real session ID', () => {
  const parse = inSession(savedId)
  expect(parse([SESSION, 5])).toEqual({ sessionId: SESSION, input: 5 })
  for (const wrong of [undefined, null, 7, '', 'x', `${SESSION}\n`, SESSION.toUpperCase()]) {
    expect(() => parse([wrong, 5])).toThrow('invalid session')
  }
})

test('an ID is a whole number from 1', () => {
  expect(savedId([1])).toBe(1)
  for (const wrong of [0, -1, 1.5, NaN, Infinity, '1', null, undefined, {}]) {
    expect(() => savedId([wrong])).toThrow('invalid ID')
  }
})

test('text has a size limit', () => {
  expect(text([''])).toBe('')
  expect(text(['a'.repeat(MAX_INPUT_BYTES)])).toHaveLength(MAX_INPUT_BYTES)
  expect(() => text(['a'.repeat(MAX_INPUT_BYTES + 1)])).toThrow('invalid text')
  expect(() => text([42])).toThrow('invalid text')
})

test('the error never repeats the value, because it could be a secret', () => {
  expect(() => savedId(['my-secret'])).not.toThrow('my-secret')
  expect(() => savedId(['my-secret'])).toThrow()
})

test('refuses arguments that nobody asked for', () => {
  expect(() => noArguments([])).not.toThrow()
  expect(() => noArguments([1])).toThrow('invalid arguments')
})
