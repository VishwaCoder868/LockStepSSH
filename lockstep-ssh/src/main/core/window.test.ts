import { afterEach, expect, test, vi } from 'vitest'

const is = vi.hoisted(() => ({ dev: false }))
vi.mock('electron', () => ({ BrowserWindow: class {} }))
vi.mock('@electron-toolkit/utils', () => ({ is }))

import { isPage, pageUrl } from './window'

afterEach(() => {
  is.dev = false
  vi.unstubAllEnvs()
})

test('the built app trusts only its own page files', () => {
  expect(pageUrl('index.html')).toMatch(/^file:.*\/renderer\/index\.html$/)
  expect(isPage(pageUrl('index.html'), 'index.html')).toBe(true)
  expect(isPage(`${pageUrl('index.html')}#part`, 'index.html')).toBe(true)
  for (const url of [
    pageUrl('secret.html'), // our page, but the wrong one
    'file:///tmp/renderer/index.html',
    'https://example.com/index.html',
    'about:blank',
    ''
  ]) {
    expect(isPage(url, 'index.html')).toBe(false)
  }
})

test('the built app ignores the address of a development server', () => {
  vi.stubEnv('ELECTRON_RENDERER_URL', 'http://localhost:5173')
  expect(pageUrl('index.html')).toMatch(/^file:/)
})

test('development trusts only the local Vite server', () => {
  is.dev = true
  vi.stubEnv('ELECTRON_RENDERER_URL', 'http://localhost:5173')
  expect(isPage('http://localhost:5173/', 'index.html')).toBe(true)
  expect(isPage('http://localhost:5173/secret.html', 'secret.html')).toBe(true)
  expect(isPage('http://localhost:9999/', 'index.html')).toBe(false)
})
