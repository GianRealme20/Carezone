import env from '../start/env.js'
import app from '@adonisjs/core/services/app'
import { defineConfig, stores } from '@adonisjs/session'

const sameSite = env.get('SESSION_SAME_SITE', 'lax') as 'lax' | 'strict' | 'none'

const sessionConfig = defineConfig({
  enabled: true,
  cookieName: 'adonis-session',

  /**
   * When set to true, the session id cookie will be deleted
   * once the user closes the browser.
   */
  clearWithBrowser: false,

  /**
   * Define how long to keep the session data alive without
   * any activity.
   */
  age: '2h',

  /**
   * Configuration for session cookie and the
   * cookie store
   */
  /**
   * SameSite=None is required when the frontend is hosted on a different
   * site (for example localhost:5173 -> api.onrender.com). Browsers only
   * accept SameSite=None together with Secure cookies over HTTPS.
   */
  cookie: {
    path: '/',
    httpOnly: true,
    secure: app.inProduction || sameSite === 'none',
    sameSite,
  },

  /**
   * The store to use. Make sure to validate the environment
   * variable in order to infer the store name without any
   * errors.
   */
  store: env.get('SESSION_DRIVER'),

  /**
   * List of configured stores. Refer documentation to see
   * list of available stores and their config.
   */
  stores: {
    cookie: stores.cookie(),
  },
})

export default sessionConfig
