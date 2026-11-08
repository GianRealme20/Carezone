import env from '../start/env.js'
import app from '@adonisjs/core/services/app'
import { Secret } from '@adonisjs/core/helpers'
import { defineConfig } from '@adonisjs/core/http'

/**
 * The app key is used for encrypting cookies, generating signed URLs,
 * and by the "encryption" module.
 *
 * The encryption module will fail to decrypt data if the key is lost or
 * changed. Therefore it is recommended to keep the app key secure.
 */
export const appKey = new Secret(env.get('APP_KEY'))

const sameSite = env.get('SESSION_SAME_SITE', 'lax') as 'lax' | 'strict' | 'none'

/**
 * The configuration settings used by the HTTP server
 */
export const http = defineConfig({
  generateRequestId: true,
  allowMethodSpoofing: false,

  /**
   * Enabling async local storage will let you access HTTP context
   * from anywhere inside your application.
   */
  useAsyncLocalStorage: false,

  /**
   * Hosting platforms (Render, Railway, Fly, Nginx) forward the real client
   * address in X-Forwarded-For. Trusting the proxy is required for the rate
   * limiter to see the real IP instead of the proxy IP.
   */
  trustProxy: env.get('TRUST_PROXY', true),

  /**
   * Manage cookies configuration. The settings for the session id cookie are
   * defined inside the "config/session.ts" file.
   */
  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: app.inProduction || sameSite === 'none',
    sameSite,
  },
})
