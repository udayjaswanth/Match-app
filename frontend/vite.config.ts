import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the Python API runs on port 8000; Vite forwards /api to it.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': process.env.API_URL ?? 'http://127.0.0.1:8000',
    },
  },
})
