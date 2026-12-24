import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { constants, brotliCompressSync, gzipSync } from 'node:zlib'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { type Plugin, defineConfig } from 'vite'

/**
 * Writes a Brotli and a gzip copy of every built script, style and font that shrinks, once at build time; the server
 * sends the one the browser accepts (`apps/server/src/web-files.ts`).
 */
function compressed(): Plugin {
  let out = ''
  return {
    name: 'compressed-copies',
    apply: 'build',
    configResolved: (config) => {
      out = path.resolve(config.root, config.build.outDir, 'assets')
    },
    closeBundle: () => {
      for (const name of readdirSync(out)) {
        const file = path.join(out, name)
        if (!/\.(js|css|svg|ttf)$/.test(name) || statSync(file).size < 1024) continue
        const source = readFileSync(file)
        const params = { [constants.BROTLI_PARAM_SIZE_HINT]: source.length }
        writeFileSync(`${file}.br`, brotliCompressSync(source, { params }))
        writeFileSync(`${file}.gz`, gzipSync(source, { level: 9 }))
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), compressed()],
  // One React for the app and @nc/orbit-view.
  resolve: { dedupe: ['react', 'react-dom', 'react-i18next', 'i18next'] },
  build: {
    // The manifest lets scripts/bundle-report.mjs measure what each route downloads.
    manifest: true,
  },
  server: {
    port: 5173,
    // The browser tests run their own API on another port, so they can run next to `pnpm dev`.
    proxy: { '/api': { target: `http://localhost:${process.env.NC_API_PORT ?? 3001}`, changeOrigin: false } },
  },
})
