import { defineConfig } from '@adonisjs/cors'
import { allowedOrigins } from '../app/helpers/allowed_origins.js'

/**
 * Only the deployed frontend origin listed in CORS_ORIGINS may call the API
 * with credentials. Never use `origin: true` unconditionally: it reflects any
 * website and would allow third-party sites to send the session cookie.
 */
const corsConfig = defineConfig({
  enabled: true,
  origin: (requestOrigin) => allowedOrigins().includes(requestOrigin),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  headers: true,
  exposeHeaders: [],
  credentials: true,
  maxAge: 90,
})

export default corsConfig
