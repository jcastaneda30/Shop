import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Inlined assets become data: URIs, which the CloudFront CSP (img-src 'self' ...) blocks.
    // As files under /assets/ they are same-origin and cached like the rest of the build.
    assetsInlineLimit: 0,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
