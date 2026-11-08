import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import env from '#start/env'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Server-to-server callbacks (no browser Origin header) that must not be
 * blocked by the browser CSRF check.
 */
const EXEMPT_PATHS = new Set(['/donations/webhook/paymongo'])

function allowedOrigins() {
  return env
    .get('CORS_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

/**
 * Cross-site request forgery protection for cookie-authenticated requests.
 *
 * Because the API and frontend may live on different sites, the session
 * cookie uses `SameSite=None`, which means browsers attach it to cross-site
 * requests. CORS only prevents the attacker from *reading* the response; it
 * does not stop a simple HTML form from sending a state-changing request.
 *
 * Browsers always send an `Origin` header on cross-origin unsafe requests.
 * Rejecting unsafe requests whose Origin/Referer is not in `CORS_ORIGINS`
 * blocks those form-based attacks while still allowing the official frontend
 * and server-to-server callbacks.
 */
export default class CsrfOriginMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (SAFE_METHODS.has(ctx.request.method())) {
      return next()
    }

    const path = ctx.request.url().split('?')[0]
    if (EXEMPT_PATHS.has(path)) {
      return next()
    }

    const origin = ctx.request.header('origin')
    if (origin) {
      if (!allowedOrigins().includes(origin)) {
        return ctx.response.forbidden({
          message: 'Request origin is not allowed',
          code: 'CSRF_ORIGIN_REJECTED',
        })
      }
      return next()
    }

    // Some browsers omit Origin on same-origin requests; fall back to Referer.
    const referer = ctx.request.header('referer')
    if (referer) {
      try {
        const refererOrigin = new URL(referer).origin
        if (!allowedOrigins().includes(refererOrigin)) {
          return ctx.response.forbidden({
            message: 'Request origin is not allowed',
            code: 'CSRF_ORIGIN_REJECTED',
          })
        }
      } catch {
        return ctx.response.forbidden({
          message: 'Invalid referer header',
          code: 'CSRF_ORIGIN_REJECTED',
        })
      }
    }

    // No Origin and no Referer: not a browser form submission (for example a
    // curl request, a mobile app, or a server-to-server webhook).
    return next()
  }
}
