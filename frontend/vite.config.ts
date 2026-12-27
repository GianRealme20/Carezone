import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Development-only proxy. It exists so you can edit the React code locally;
 * it is NOT how the deployed system works. In production, the static web host
 * performs the same /api/* rewrite to the API service (see render.yaml).
 */
const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3333'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      // Uploaded images returned by the API use root-relative paths.
      '/uploads': { target: API_TARGET, changeOrigin: true },
      '/proofs': { target: API_TARGET, changeOrigin: true },
    },
  },
})
