import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import app from '@adonisjs/core/services/app'

/**
 * Baseline security headers for a JSON API.
 *
 * These headers prevent MIME sniffing, clickjacking, and referrer leaks, and
 * enable HSTS in production. The API is consumed cross-origin by the
 * frontend, so resources are allowed to be embedded cross-origin while the
 * response itself cannot be framed.
 */
export default class SecurityHeadersMiddleware {
  async handle({ response }: HttpContext, next: NextFn) {
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('X-Frame-Options', 'DENY')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('X-Permitted-Cross-Domain-Policies', 'none')
    response.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    response.header('Cross-Origin-Resource-Policy', 'cross-origin')
    response.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")

    if (app.inProduction) {
      response.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }

    return next()
  }
}
