import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const policy =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; form-action 'none'; base-uri 'none'; object-src 'none'"

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'production-policy',
      apply: 'build',
      transformIndexHtml() {
        return [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
            injectTo: 'head-prepend',
          },
        ]
      },
    },
  ],
  build: {
    target: 'es2023',
    // Use the same single JS entry for the website and the offline HTML build.
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
    chunkSizeWarningLimit: 850,
  },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
})
