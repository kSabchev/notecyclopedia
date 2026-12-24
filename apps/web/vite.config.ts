import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
