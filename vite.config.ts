import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import fs from 'node:fs'
import path from 'node:path'

function copyPdfjsAssetsPlugin(): Plugin {
  const pdfjsDir = path.resolve(__dirname, 'node_modules/pdfjs-dist')
  const assetDirs = ['cmaps', 'standard_fonts']

  return {
    name: 'copy-pdfjs-assets',
    configureServer(server) {
      for (const dir of assetDirs) {
        const srcDir = path.resolve(pdfjsDir, dir)
        server.middlewares.use(`/${dir}`, (req, res, next) => {
          const reqPath = (req.url || '/').split('?')[0].replace(/^\/+/, '')
          const filePath = path.resolve(srcDir, reqPath)
          if (
            filePath.startsWith(srcDir + path.sep) &&
            fs.existsSync(filePath) &&
            fs.statSync(filePath).isFile()
          ) {
            fs.createReadStream(filePath).pipe(res)
            return
          }
          next()
        })
      }
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist')
      for (const dir of assetDirs) {
        const srcDir = path.join(pdfjsDir, dir)
        if (fs.existsSync(srcDir)) {
          fs.cpSync(srcDir, path.join(outDir, dir), { recursive: true })
        }
      }
    }
  }
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    copyPdfjsAssetsPlugin(),
    electron([
      {
        entry: 'electron/main.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: ['electron']
            }
          }
        }
      },
      {
        entry: 'electron/preload.ts',
        onstart(args) {
          args.reload()
        },
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: ['electron']
            }
          }
        }
      }
    ]),
    renderer()
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
})
