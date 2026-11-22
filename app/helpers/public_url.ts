import env from '#start/env'

/**
 * Public URLs of the deployed system.
 *
 * These are only fallbacks: APP_URL / API_URL should always be set by the host
 * (Render sets them in render.yaml). They exist so a missing value never makes
 * a link, redirect, or OAuth callback silently point back at localhost.
 */
export const DEPLOYED_URL = 'https://carezone-web.onrender.com'
export const DEPLOYED_API_URL = 'https://carezone-api.onrender.com'

export function publicUrl() {
  return env.get('APP_URL', DEPLOYED_URL).replace(/\/$/, '')
}

export function apiPublicUrl() {
  return env.get('API_URL', DEPLOYED_API_URL).replace(/\/$/, '')
}
