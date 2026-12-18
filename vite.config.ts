import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  worker: { format: 'es' },
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1100 },
})
