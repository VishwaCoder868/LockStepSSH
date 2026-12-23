import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@contracts': resolve('src/contracts'), '@': resolve('src/renderer/src') } },
  test: { include: ['src/**/*.test.ts'] }
})
