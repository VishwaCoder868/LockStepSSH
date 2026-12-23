import { expect, test } from 'vitest'
import { dateText, sizeText } from './format'

test('sizes look like in the GNOME file manager', () => {
  expect([0, 1, 999, 1000, 2_400, 999_999, 412_000_000].map(sizeText)).toEqual([
    '0 bytes',
    '1 byte',
    '999 bytes',
    '1.0 kB',
    '2.4 kB',
    '1.0 MB',
    '412.0 MB'
  ])
})

test('dates are short when they are recent', () => {
  const now = new Date(2026, 0, 1, 12, 0)
  const show = (...date: [number, number, number, number, number]): string =>
    dateText(new Date(...date).getTime() / 1000, now)
  expect(show(2026, 0, 1, 9, 5)).toBe('09:05')
  expect(show(2025, 11, 31, 23, 59)).toBe('Yesterday')
  expect(show(2025, 11, 30, 10, 0)).toBe('30 Dec 2025')
})
