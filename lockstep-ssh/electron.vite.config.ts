import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const alias = { '@contracts': resolve('src/contracts') }

export default defineConfig({
  main: { resolve: { alias } },
  preload: {
    resolve: { alias },
    build: {
      // Each preload must be one complete file. The sandbox cannot load a second one.
      isolatedEntries: true,
      externalizeDeps: false,
      rolldownOptions: {
        input: {
          index: resolve('src/preload/index.ts'),
          secret: resolve('src/preload/secret.ts')
        }
      }
    }
  },
  renderer: {
    build: {
      rolldownOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          secret: resolve('src/renderer/secret.html')
        }
      }
    },
    // '@/' is the short form that shadcn/ui uses for the UI folder.
    resolve: { alias: { ...alias, '@': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss()]
  }
})
