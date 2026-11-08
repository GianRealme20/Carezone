import { defineConfig } from '@adonisjs/cors'
import env from '#start/env'

/**
 * Only the frontend origins listed in CORS_ORIGINS may call the API with
 * credentials. Never use `origin: true` in production: it reflects any
 * website and would allow third-party sites to send the session cookie.
 *
 * Local development defaults to the Vite dev server.
 */
const allowedOrigins = env
  .get('CORS_ORIGINS', 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const corsConfig = defineConfig({
  enabled: true,
  origin: allowedOrigins,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  headers: true,
  exposeHeaders: [],
  credentials: true,
  maxAge: 90,
})

export default corsConfig
