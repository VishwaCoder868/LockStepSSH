// These tests protect the module borders. If you break a rule, `npm test` tells you where.
// The rules are explained in ARCHITECTURE.md.

import { existsSync, readdirSync, readFileSync } from 'fs'
import { dirname, join, posix, relative, resolve, sep } from 'path'
import { expect, test } from 'vitest'

const SRC = resolve('src')

/** Which other modules may each backend module use? Keep these lists short. */
const BACKEND_MODULES: Record<string, string[]> = {
  secrets: [],
  connection: ['secrets'],
  terminal: [],
  files: [],
  servers: [],
  privilege: ['secrets'],
  userTracking: [],
  window: []
}

/** A module uses the contract with its own name. These are the only exceptions. */
const OTHER_CONTRACTS: Record<string, string[]> = {
  connection: ['servers'], // the UI shows which saved server is connected
  privilege: ['userTracking'] // su or sudo?
}

interface Import {
  from: string
  to: string
}

/** All our own code, without tests. */
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((file) => file.split(sep).join('/'))
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.test.ts'))
  .map((file) => ({ file, code: readFileSync(join(SRC, file), 'utf8') }))

/** Every import between two of our own files, as paths inside src/. */
function ourImports(): Import[] {
  return sources.flatMap(({ file: from, code }) => {
    const targets = [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
    return targets.flatMap((target) => {
      if (target.startsWith('@contracts/')) return { from, to: target.replace('@', '') }
      if (target.startsWith('@/')) return { from, to: target.replace('@', 'renderer/src') }
      if (!target.startsWith('.')) return [] // a package from npm
      const path = relative(SRC, resolve(SRC, dirname(from), target))
      if (path.startsWith('..')) return [] // not code, for example the app icon
      return { from, to: path.split(sep).join(posix.sep) }
    })
  })
}

const imports = ourImports()

/** 'main/modules/files/ipc' -> { side: 'main/modules', name: 'files', inside: 'ipc' } */
function moduleOf(path: string): { side: string; name: string; inside: string } | null {
  const match = /^(main\/modules|renderer\/src\/modules)\/([^/]+)(?:\/(.+))?$/.exec(path)
  return match && { side: match[1], name: match[2], inside: match[3] ?? 'index' }
}

const broken = (rule: (edge: Import) => boolean): string[] =>
  imports.filter(rule).map(({ from, to }) => `${from} -> ${to}`)

test('the check really finds imports', () => {
  expect(imports.length).toBeGreaterThan(30)
})

test('a module is used only through its index file', () => {
  expect(
    broken(({ from, to }) => {
      const target = moduleOf(to)
      const source = moduleOf(from)
      if (!target || target.inside === 'index') return false
      return source?.side !== target.side || source.name !== target.name
    })
  ).toEqual([])
})

test('backend modules use only the modules on their list', () => {
  expect(
    broken(({ from, to }) => {
      const source = moduleOf(from)
      const target = moduleOf(to)
      if (source?.side !== 'main/modules' || !target || source.name === target.name) return false
      return !BACKEND_MODULES[source.name]?.includes(target.name)
    })
  ).toEqual([])
})

test('every backend module is on the list', () => {
  const folders = readdirSync(join(SRC, 'main/modules'))
  for (const folder of folders)
    expect(existsSync(join(SRC, 'main/modules', folder, 'index.ts'))).toBe(true)
  expect(folders.sort()).toEqual(Object.keys(BACKEND_MODULES).sort())
})

test('UI modules do not use each other', () => {
  expect(
    broken(({ from, to }) => {
      const source = moduleOf(from)
      const target = moduleOf(to)
      return source?.side === 'renderer/src/modules' && !!target && source.name !== target.name
    })
  ).toEqual([])
})

test('shared UI parts never use a UI module or the app layer', () => {
  expect(
    broken(
      ({ from, to }) =>
        /^renderer\/src\/(components|lib)\//.test(from) &&
        /^renderer\/src\/(modules|app)\//.test(to)
    )
  ).toEqual([])
})

test('modules never use the app layer, and core never uses modules', () => {
  expect(
    broken(
      ({ from, to }) =>
        (from.startsWith('main/modules/') && /^main\/(app\/|index)/.test(to)) ||
        (from.startsWith('renderer/src/modules/') && to.startsWith('renderer/src/app/')) ||
        (from.startsWith('main/core/') && /^main\/(app\/|modules\/|index)/.test(to))
    )
  ).toEqual([])
})

test('UI, preload and backend share only the contracts', () => {
  const sideOf = (path: string): string => path.split('/')[0]
  expect(
    broken(({ from, to }) => sideOf(from) !== sideOf(to) && sideOf(to) !== 'contracts')
  ).toEqual([])
})

test('a module uses only its own contract', () => {
  expect(
    broken(({ from, to }) => {
      const source = moduleOf(from)
      if (!source || !to.startsWith('contracts/')) return false
      const contract = to.replace('contracts/', '')
      return contract !== source.name && !OTHER_CONTRACTS[source.name]?.includes(contract)
    })
  ).toEqual([])
})

test('only the UI part of a module talks to its backend part', () => {
  const calls = sources.flatMap(({ file, code }) =>
    file.startsWith('renderer/')
      ? [...code.matchAll(/\blockstep\b(?:\s*\.\s*(\w+))?/g)].map(([, api]) => ({ file, api }))
      : []
  )
  expect(calls.length).toBeGreaterThan(10)
  expect(calls.filter(({ file, api }) => moduleOf(file)?.name !== api)).toEqual([])
})

test('only the ipc.ts of a module answers messages from the UI', () => {
  expect(
    broken(
      ({ from, to }) =>
        to === 'main/core/ipc' && !/^main\/(modules\/\w+\/ipc|app\/sessions)\.ts$/.test(from)
    )
  ).toEqual([])
  const direct = sources.filter(({ code }) => /\bipcMain\b/.test(code)).map(({ file }) => file)
  expect(direct).toEqual(['main/core/ipc.ts'])
})

test('no file uses itself through other files', () => {
  const next = new Map<string, string[]>()
  const files = new Set(sources.map(({ file }) => file))
  for (const { from, to } of imports) {
    const target = [to, `${to}.ts`, `${to}.tsx`, `${to}/index.ts`].find((path) => files.has(path))
    if (target) next.set(from, [...(next.get(from) ?? []), target])
  }
  const reaches = (start: string): boolean => {
    const seen = new Set<string>()
    const open = [...(next.get(start) ?? [])]
    for (let file = open.pop(); file; file = open.pop()) {
      if (file === start) return true
      if (!seen.has(file)) open.push(...(next.get(file) ?? []))
      seen.add(file)
    }
    return false
  }
  expect(next.size).toBeGreaterThan(30)
  expect([...files].filter(reaches)).toEqual([])
})
