import env from '#start/env'

/**
 * Origins allowed to call the API with the session cookie.
 *
 * The deployed system has a single public host (carezone-web.onrender.com).
 * The web host rewrites /api/* to the API, so the browser only ever talks to
 * that one origin. We therefore trust exactly the origins in CORS_ORIGINS —
 * no localhost, no 127.0.0.1, and no auto-detected Wi-Fi/LAN addresses.
 */
export function allowedOrigins(): string[] {
  return env
    .get('CORS_ORIGINS', 'https://carezone-web.onrender.com')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
