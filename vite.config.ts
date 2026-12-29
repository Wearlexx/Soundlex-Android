import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: process.env.VITE_WEB_BASE || '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5179,
    host: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
})
